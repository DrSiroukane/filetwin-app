import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Api, RequestInput, State } from '../shared/api';

// The main process checks every request, and fills in what may be left out.
const request = (value: RequestInput) => ipcRenderer.invoke('request', value);

const api: Api = {
  getState: () => request({ type: 'getState' }),
  onChange(listener) {
    const forward = (_event: unknown, change: Pick<State, 'progress'>) => listener(change);
    ipcRenderer.on('change', forward);
    return () => ipcRenderer.off('change', forward);
  },
  chooseReport: () => ipcRenderer.invoke('chooseReport'),
  openDroppedReport: (file) => ipcRenderer.invoke('openReport', webUtils.getPathForFile(file)),
  chooseFolder: (place) => ipcRenderer.invoke('chooseFolder', place),
  setMode: (mode) => request({ type: 'setMode', mode }),
  getStorage: () => request({ type: 'getStorage' }),
  clearData: (what) => ipcRenderer.invoke('clearData', what),
  getAppInfo: () => ipcRenderer.invoke('getAppInfo'),
  copyTechnicalDetails: () => ipcRenderer.invoke('copyTechnicalDetails'),
  openChromiumLicences: () => ipcRenderer.invoke('openChromiumLicences'),
  getAppearance: () => ipcRenderer.invoke('getAppearance'),
  getLanguage: () => ipcRenderer.invoke('getLanguage'),
  setLanguage: (choice) => ipcRenderer.invoke('setLanguage', choice),
  setAppearance: (appearance) => ipcRenderer.invoke('setAppearance', appearance),
  setKinds: (kinds) => request({ type: 'setKinds', kinds }),
  removeFolder: (id) => request({ type: 'removeFolder', id }),
  start: (fromScratch) => request({ type: 'start', fromScratch }),
  stop: () => request({ type: 'stop' }),
  getRows: (options) => request({ type: 'getRows', ...options }),
  getFolders: (options) => request({ type: 'getFolders', ...options }),
  getDetails: (index) => request({ type: 'getDetails', index }),
  decide: (index, suggestion, decision) => request({ type: 'decide', index, suggestion, decision }),
  showCopy: (index, copy) => ipcRenderer.invoke('showCopy', index, copy),
  getThumbnail: (index) => ipcRenderer.invoke('getThumbnail', index),
  trashFiles: (indexes) => ipcRenderer.invoke('trashFiles', indexes),
  exportResults: (kind) => ipcRenderer.invoke('exportResults', kind),
  showSaved: () => ipcRenderer.invoke('showSaved'),
  copyText: (text) => ipcRenderer.invoke('copyText', text),
};

contextBridge.exposeInMainWorld('filetwin', api);
