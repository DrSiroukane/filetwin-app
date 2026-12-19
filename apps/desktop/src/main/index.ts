import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { formatFor, type Language, ltr, messagesFor, pickLanguage } from '@filetwin/i18n';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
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
  LANGUAGE_CHOICES,
  type LanguageChoice,
  PLACES,
  requestSchema,
  type Thumbnail,
  type Thumbnailable,
  type TrashPlan,
} from '../shared/api';
import { ScannerProcess } from './scanner';

const developmentUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;
const pagePath = join(import.meta.dirname, '../renderer/index.html');

let window: BrowserWindow | null = null;
const scanner = new ScannerProcess(
  (change) => window?.webContents.send('change', change),
  () => language,
);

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
const settingsFile = () => join(app.getPath('userData'), 'settings.json');
const appearanceSchema = z.enum(APPEARANCES);
const languageSchema = z.enum(LANGUAGE_CHOICES);

interface Settings {
  appearance: Appearance;
  language: LanguageChoice;
}

/** Light or dark, and the language. Versions 0.5 and 0.6 kept only the appearance, elsewhere. */
function savedSettings(): Settings {
  const read = (name: string) => {
    try {
      return JSON.parse(readFileSync(join(app.getPath('userData'), name), 'utf8'));
    } catch {
      return {};
    }
  };
  const saved = { ...read('appearance.json'), ...read('settings.json') };
  return {
    appearance: appearanceSchema.catch('auto').parse(saved.appearance),
    language: languageSchema.catch('auto').parse(saved.language),
  };
}

function saveSettings(change: Partial<Settings>) {
  const temporary = `${settingsFile()}.tmp`;
  writeFileSync(temporary, JSON.stringify({ ...savedSettings(), ...change }));
  renameSync(temporary, settingsFile());
}

const savedAppearance = () => savedSettings().appearance;

/** Automatic takes the first of Windows' languages that FileTwin speaks (BR-UI-05). */
const languageOf = (choice: LanguageChoice): Language =>
  choice === 'auto' ? pickLanguage(app.getPreferredSystemLanguages()) : choice;
let language: Language = 'en';
const t = () => messagesFor(language);

function applyAppearance(appearance: Appearance) {
  nativeTheme.themeSource = appearance === 'auto' ? 'system' : appearance;
  window?.setBackgroundColor(pageColor());
}

/** The page's own colour, so that the window never flashes another one. */
const pageColor = () => (nativeTheme.shouldUseDarkColors ? '#0F1419' : '#F4F6F8');

handle('getAppearance', async () => savedAppearance());

handle('getLanguage', async () => ({ choice: savedSettings().language, language }));

handle('setLanguage', async (value) => {
  const choice = languageSchema.parse(value);
  saveSettings({ language: choice });
  language = languageOf(choice);
  await scanner.send({ type: 'setLanguage', language });
  return language;
});

/** Each clearing says what it forgets before it is done (BR-UI-03). */
handle('clearData', async (value) => {
  const what = z.enum(CLEARINGS).parse(value);
  const text = t().desktop.dialogs.clearing[what];
  const { response } = await dialog.showMessageBox(parent(), {
    type: 'warning',
    message: text.message,
    detail: text.detail,
    buttons: [text.button, t().common.cancel],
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
  saveSettings({ appearance });
  applyAppearance(appearance);
});

handle('request', (value) => scanner.send(requestSchema.parse(value)));

handle('chooseReport', async () => {
  const { filePaths } = await dialog.showOpenDialog(parent(), {
    title: t().desktop.dialogs.openReport,
    filters: [
      { name: t().desktop.dialogs.reports, extensions: ['gz'] },
      { name: t().desktop.dialogs.allFiles, extensions: ['*'] },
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
        ? t().desktop.dialogs.chooseSearch
        : t().desktop.dialogs.chooseSide(t().common.sides[place]),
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
  if (typeof path !== 'string') return t().desktop.errors.driveNotConnected;
  shell.showItemInFolder(path);
  return null;
});

/** Big enough for the grid's squares on a high-resolution screen. */
const THUMBNAIL = 256;

handle('getThumbnail', async (index) => {
  // As for showCopy, the window only gives a number.
  const file = (await scanner.send({
    type: 'thumbnailPath',
    index: position.parse(index),
  })) as Thumbnailable;
  const none: Thumbnail = { url: null, cloudOnly: file !== null && 'cloudOnly' in file };
  if (!file || !('path' in file)) return none;
  try {
    const image = await nativeImage.createThumbnailFromPath(file.path, {
      width: THUMBNAIL,
      height: THUMBNAIL,
    });
    return image.isEmpty() ? none : { url: image.toDataURL(), cloudOnly: false };
  } catch {
    // Windows has no picture for this kind of file.
    return none;
  }
});

/** The files that stay, with why, a few of them by name. */
function refusedText(plan: TrashPlan) {
  const text = t().desktop.dialogs.trash;
  if (plan.refused.length === 0) return '';
  const shown = plan.refused
    .slice(0, 5)
    .map(({ path, reason }) => `• ${ltr(path)}: ${text.reasons[reason]}`);
  if (plan.refused.length > 5) shown.push(text.more(plan.refused.length - 5));
  return [text.refused(plan.refused.length), ...shown].join('\n');
}

// BR-SAFE-04 to BR-SAFE-06: identical files only, checked, asked first, and to the Recycle Bin.
handle('trashFiles', async (value) => {
  // The window only gives numbers, so it can't make this delete an arbitrary path.
  const indexes = z.array(position).min(1).max(1_000_000).parse(value);
  const text = t().desktop.dialogs.trash;
  const plan = (await scanner.send({ type: 'trashPlan', indexes })) as TrashPlan;
  if (plan.files.length === 0) {
    await dialog.showMessageBox(parent(), {
      type: 'info',
      message: text.none,
      detail: refusedText(plan),
      noLink: true,
    });
    return null;
  }
  const bytes = plan.files.reduce((total, file) => total + file.size, 0);
  const { response } = await dialog.showMessageBox(parent(), {
    type: 'warning',
    message: text.message(plan.files.length, bytes),
    detail: [
      text.seen(plan.copyDrives.join(', '), formatFor(language).date(plan.comparedAt)),
      text.restore,
      refusedText(plan),
    ]
      .filter(Boolean)
      .join('\n\n'),
    buttons: [text.button, t().common.cancel],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  if (response !== 0) return null;
  // Checked again: a file may have changed while the question was open.
  const again = (await scanner.send({
    type: 'trashPlan',
    indexes: plan.files.map((file) => file.index),
  })) as TrashPlan;
  const moved: number[] = [];
  for (const file of again.files) {
    try {
      await shell.trashItem(file.path);
      moved.push(file.index);
    } catch {
      // Counted below with the files that changed meanwhile.
    }
  }
  if (moved.length > 0) await scanner.send({ type: 'forgetDeleted', indexes: moved });
  return { moved: moved.length, failed: plan.files.length - moved.length };
});

handle('exportResults', async (value) => {
  const kind = z.enum(['phone', 'csv']).parse(value);
  const { response } = await dialog.showMessageBox(parent(), {
    type: 'info',
    message: t().desktop.dialogs.privateMessage,
    detail: t().desktop.dialogs.privateDetail,
    buttons: [t().desktop.dialogs.continue, t().common.cancel],
    defaultId: 0,
    cancelId: 1,
  });
  if (response !== 0) return null;
  const date = new Date().toLocaleDateString('sv-SE');
  const { filePath } = await dialog.showSaveDialog(parent(), {
    title: t().desktop.dialogs.saveResults,
    defaultPath: join(
      app.getPath('downloads'),
      kind === 'csv' ? t().desktop.dialogs.tableName(date) : `FileTwin-results-${date}.filetwin.gz`,
    ),
    filters: [
      kind === 'csv'
        ? { name: t().desktop.dialogs.table, extensions: ['csv'] }
        : { name: t().desktop.dialogs.results, extensions: ['gz'] },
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
    language = languageOf(savedSettings().language);
    // With Auto, the window's own colour follows Windows too.
    nativeTheme.on('updated', () => window?.setBackgroundColor(pageColor()));
    createWindow();
  });
}
