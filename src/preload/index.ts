import { contextBridge, ipcRenderer } from 'electron';
import type { GameCenterApi } from '../shared/types';

const api: GameCenterApi = {
  version: String(ipcRenderer.sendSync('app:version')),
  getLibrary: () => ipcRenderer.invoke('library:get'),
  rescan: () => ipcRenderer.invoke('library:rescan'),
  onLibraryUpdated: (cb) => {
    const h = (_e: unknown, s: Parameters<typeof cb>[0]) => cb(s);
    ipcRenderer.on('library:updated', h);
    return () => ipcRenderer.removeListener('library:updated', h);
  },
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  run: (a) => ipcRenderer.invoke('action:run', a),
  pickExe: () => ipcRenderer.invoke('dialog:pickExe'),
  accounts: () => ipcRenderer.invoke('accounts:status'),
  connectAccount: (id) => ipcRenderer.invoke('accounts:connect', id),
  openBrowserLogin: (id) => ipcRenderer.invoke('accounts:openBrowserLogin', id),
  submitLoginCode: (id, text) => ipcRenderer.invoke('accounts:submitCode', id, text),
  disconnectAccount: (id) => ipcRenderer.invoke('accounts:disconnect', id),
  launcherAccount: (id) => ipcRenderer.invoke('accounts:launcher', id),
  forgetPlatform: (id) => ipcRenderer.invoke('platform:forget', id),
  pickImage: () => ipcRenderer.invoke('dialog:pickImage'),
  logPath: () => ipcRenderer.invoke('logs:path'),
  openLogs: () => ipcRenderer.invoke('logs:open'),
  clipboardLogin: (id) => ipcRenderer.invoke('accounts:clipboardLogin', id),
  steamSignIn: () => ipcRenderer.invoke('accounts:steam'),
  steamKeepUpdated: (appIds) => ipcRenderer.invoke('steam:keepUpdated', appIds)
};

contextBridge.exposeInMainWorld('gameCenter', api);
