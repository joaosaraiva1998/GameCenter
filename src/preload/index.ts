import { contextBridge, ipcRenderer } from 'electron';
import type { GameCenterApi } from '../shared/types';

const api: GameCenterApi = {
  getLibrary: () => ipcRenderer.invoke('library:get'),
  rescan: () => ipcRenderer.invoke('library:rescan'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  run: (a) => ipcRenderer.invoke('action:run', a),
  pickExe: () => ipcRenderer.invoke('dialog:pickExe'),
  accounts: () => ipcRenderer.invoke('accounts:status'),
  connectAccount: (id) => ipcRenderer.invoke('accounts:connect', id),
  disconnectAccount: (id) => ipcRenderer.invoke('accounts:disconnect', id),
  steamSignIn: () => ipcRenderer.invoke('accounts:steam')
};

contextBridge.exposeInMainWorld('gameCenter', api);
