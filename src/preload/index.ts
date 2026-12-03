import { contextBridge, ipcRenderer } from 'electron';
import type { GameCenterApi } from '../shared/types';

const api: GameCenterApi = {
  getLibrary: () => ipcRenderer.invoke('library:get'),
  rescan: () => ipcRenderer.invoke('library:rescan'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (s) => ipcRenderer.invoke('settings:save', s),
  run: (a) => ipcRenderer.invoke('action:run', a),
  pickExe: () => ipcRenderer.invoke('dialog:pickExe')
};

contextBridge.exposeInMainWorld('gameCenter', api);
