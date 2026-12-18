import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeTheme,
  session,
  shell,
} from 'electron';
import { z } from 'zod';
import {
  APPEARANCES,
  type Appearance,
  type AppInfo,
  CLEARINGS,
  type Clearing,
  PLACES,
  requestSchema,
} from '../shared/api';
import { ScannerProcess } from './scanner';

const developmentUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
const pagePath = join(import.meta.dirname, '../renderer/index.html');

let window: BrowserWindow | null = null;
const scanner = new ScannerProcess((change) => window?.webContents.send('change', change));

/** Runs an action and returns its error as text, or null if it worked. */
async function errorOf(action: () => Promise<unknown>): Promise<string | null> {
  try {
    await action();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

type Handler = (...values: unknown[]) => Promise<unknown>;

function handle(channel: string, handler: Handler) {
  ipcMain.handle(channel, (event, ...values) => {
    // Only our own page may ask. It can't navigate away or open other windows.
    const { sender, senderFrame } = event;
    if (sender !== window?.webContents || senderFrame !== sender.mainFrame)
      throw new Error('Refused');
    return handler(...values);
  });
}

const parent = () => window as BrowserWindow;

/**
 * Light or dark (BR-UI-01). Saved here rather than by the scanner, because the window needs it
 * before it opens. Electron then tells the page, the title bar and the dialogs.
 */
const appearanceFile = () => join(app.getPath('userData'), 'appearance.json');
const appearanceSchema = z.enum(APPEARANCES);

function savedAppearance(): Appearance {
  try {
    return appearanceSchema.parse(JSON.parse(readFileSync(appearanceFile(), 'utf8')).appearance);
  } catch {
    return 'auto';
  }
}

function applyAppearance(appearance: Appearance) {
  nativeTheme.themeSource = appearance === 'auto' ? 'system' : appearance;
  window?.setBackgroundColor(pageColor());
}

/** The page's own colour, so that the window never flashes another one. */
const pageColor = () => (nativeTheme.shouldUseDarkColors ? '#0F1419' : '#F4F6F8');

handle('getAppearance', async () => savedAppearance());

/** What each clearing forgets, said before it is done (BR-UI-03). */
const CLEARING_TEXT: Record<Clearing, { message: string; detail: string; button: string }> = {
  hashes: {
    message: 'Forget the files FileTwin read?',
    detail:
      'FileTwin forgets the fingerprints and photo details it read. The next search reads every file again, which can take long on a large drive. The current results are cleared.\n\nYour files are not changed.',
    button: 'Forget read files',
  },
  answers: {
    message: 'Forget your answers?',
    detail:
      'Your answers about probable versions, "Same" and "Not the same", are forgotten. Those files are suggested again.\n\nYour files are not changed.',
    button: 'Forget answers',
  },
  report: {
    message: 'Remove the phone report?',
    detail:
      "FileTwin's copy of the phone report is removed, with its results. A report you saved elsewhere stays, and you can open it again.",
    button: 'Remove report',
  },
  everything: {
    message: 'Forget everything?',
    detail:
      'Folders, results, answers, the phone report and everything FileTwin read are forgotten, as on the first start. The appearance stays.\n\nYour files are not changed.',
    button: 'Forget everything',
  },
};

handle('clearData', async (value) => {
  const what = z.enum(CLEARINGS).parse(value);
  const text = CLEARING_TEXT[what];
  const { response } = await dialog.showMessageBox(parent(), {
    type: 'warning',
    message: text.message,
    detail: text.detail,
    buttons: [text.button, 'Cancel'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  if (response !== 0) return false;
  await scanner.send({ type: 'clear', what });
  return true;
});

const appInfo = (): AppInfo => ({
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  system: `Windows ${process.getSystemVersion()}, ${process.arch}`,
});

handle('getAppInfo', async () => appInfo());

// BR-PRIV-05: versions, settings and counts, never a name or a path.
handle('copyTechnicalDetails', async () => {
  const info = appInfo();
  const counts = await scanner.send({ type: 'technicalDetails' });
  clipboard.writeText(
    [
      `FileTwin ${info.version}`,
      `Electron ${info.electron}, Chrome ${info.chrome}`,
      info.system,
      `Language: ${app.getSystemLocale()}`,
      `Appearance: ${savedAppearance()}`,
      String(counts),
    ].join('\n'),
  );
});

// Electron puts Chromium's licences next to the program, in development as when installed.
handle('openChromiumLicences', async () => {
  const error = await shell.openPath(join(dirname(process.execPath), 'LICENSES.chromium.html'));
  return error || null;
});

handle('setAppearance', async (value) => {
  const appearance = appearanceSchema.parse(value);
  const temporary = `${appearanceFile()}.tmp`;
  writeFileSync(temporary, JSON.stringify({ appearance }));
  renameSync(temporary, appearanceFile());
  applyAppearance(appearance);
});

handle('request', (value) => scanner.send(requestSchema.parse(value)));

handle('chooseReport', async () => {
  const { filePaths } = await dialog.showOpenDialog(parent(), {
    title: 'Open a phone report',
    filters: [
      { name: 'FileTwin reports', extensions: ['gz'] },
      { name: 'All files', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  const [path] = filePaths;
  return path ? errorOf(() => scanner.send({ type: 'importReport', path })) : null;
});

handle('openReport', (value) => {
  const path = z.string().min(1).parse(value);
  return errorOf(() => scanner.send({ type: 'importReport', path }));
});

handle('chooseFolder', async (value) => {
  const place = z.enum(PLACES).parse(value);
  const { filePaths } = await dialog.showOpenDialog(parent(), {
    title:
      place === 'search'
        ? 'Choose a folder or drive to search'
        : `Choose a folder or drive for side ${place.toUpperCase()}`,
    properties: ['openDirectory'],
  });
  const [path] = filePaths;
  return path ? errorOf(() => scanner.send({ type: 'addFolder', path, place })) : null;
});

const position = z.int().nonnegative();
handle('showCopy', async (index, copy) => {
  // The window only gives numbers, so it can't make this open an arbitrary path.
  const command = {
    type: 'locate',
    index: position.parse(index),
    // Null is the checked file itself, when two places are compared.
    copy: position.nullable().parse(copy),
  } as const;
  const path = await scanner.send(command);
  if (typeof path !== 'string') return "This file's drive is not connected.";
  shell.showItemInFolder(path);
  return null;
});

handle('exportResults', async (value) => {
  const kind = z.enum(['phone', 'csv']).parse(value);
  const { response } = await dialog.showMessageBox(parent(), {
    type: 'info',
    message: 'The file will contain private details',
    detail:
      'It lists the names, folders, sizes and dates of your files, on the phone and on this computer. Only share it with people you trust.',
    buttons: ['Continue', 'Cancel'],
    defaultId: 0,
    cancelId: 1,
  });
  if (response !== 0) return null;
  const date = new Date().toLocaleDateString('sv-SE');
  const { filePath } = await dialog.showSaveDialog(parent(), {
    title: 'Save the results',
    defaultPath: join(
      app.getPath('downloads'),
      kind === 'csv' ? `FileTwin results ${date}.csv` : `FileTwin-results-${date}.filetwin.gz`,
    ),
    filters: [
      kind === 'csv'
        ? { name: 'Table for spreadsheets', extensions: ['csv'] }
        : { name: 'FileTwin results', extensions: ['gz'] },
    ],
  });
  if (!filePath) return null;
  await scanner.send({
    type: 'exportResults',
    kind,
    path: filePath,
    locale: app.getSystemLocale(),
  });
  lastSaved = filePath;
  return filePath;
});

handle('copyText', async (value) => {
  clipboard.writeText(z.string().max(32_768).parse(value));
});

/** The window can only ask to show the file it just saved, not any path. */
let lastSaved: string | null = null;
handle('showSaved', async () => {
  if (lastSaved) shell.showItemInFolder(lastSaved);
});

function createWindow() {
  window = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 860,
    minHeight: 560,
    show: false,
    backgroundColor: pageColor(),
    title: 'FileTwin',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false, // It would download dictionaries.
    },
  });
  window.once('ready-to-show', () => window?.show());
  window.on('closed', () => {
    window = null;
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  if (developmentUrl) window.loadURL(developmentUrl);
  else window.loadFile(pagePath);
}

// Two copies of the app would write to the same database.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('quit', () => scanner.stop());

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) =>
      answer(false),
    );
    if (!developmentUrl) {
      Menu.setApplicationMenu(null);
      // BR-PRIV-01: the page can load its own files, and nothing from a network.
      session.defaultSession.webRequest.onBeforeRequest((details, answer) => {
        answer({ cancel: !/^(file|devtools|blob|data):/.test(details.url) });
      });
    }
    applyAppearance(savedAppearance());
    // With Auto, the window's own colour follows Windows too.
    nativeTheme.on('updated', () => window?.setBackgroundColor(pageColor()));
    createWindow();
  });
}
