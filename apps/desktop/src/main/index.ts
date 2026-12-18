import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron';
import { z } from 'zod';
import { PLACES, requestSchema } from '../shared/api';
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
  return filePath;
});

function createWindow() {
  window = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 860,
    minHeight: 560,
    show: false,
    backgroundColor: '#F4F6F8',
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
    createWindow();
  });
}
