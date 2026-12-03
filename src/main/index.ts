import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron';
import { pathToFileURL } from 'node:url';
import { ART_SCHEME, ArtKind, findSteamArt } from './steamArt';
import { onLibraryUpdated } from './library';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { Action, Settings } from '../shared/types';
import { getCachedLibrary, getSettings, saveSettings, scanAll } from './library';
import { accountsStatus, connect, disconnect, loginSteam } from './accounts';

const errorResult = (e: unknown) => {
  console.error('[accounts]', e);
  return { ok: false, error: (e as Error).message };
};

const ALLOWED_PROTOCOLS = [
  'steam:',
  'com.epicgames.launcher:',
  'goggalaxy:',
  'uplay:',
  'origin2:',
  'battlenet:',
  'https:'
];

async function runAction(a: Action): Promise<{ ok: boolean; error?: string }> {
  try {
    if (a.kind === 'url') {
      const proto = new URL(a.url).protocol;
      if (!ALLOWED_PROTOCOLS.includes(proto)) throw new Error(`Protocolo não permitido: ${proto}`);
      await shell.openExternal(a.url);
    } else if (a.kind === 'folder') {
      const err = await shell.openPath(a.path);
      if (err) throw new Error(err);
    } else {
      const child = spawn(a.path, a.args ?? [], {
        cwd: a.cwd ?? path.dirname(a.path),
        detached: true,
        stdio: 'ignore',
        windowsHide: false
      });
      await new Promise<void>((resolve, reject) => {
        child.once('spawn', resolve);
        child.once('error', reject);
      });
      child.unref();
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * The app used to be called "Game Center". Keep using that data folder when it
 * exists: connected accounts are encrypted with a key stored in the folder's
 * "Local State", so copying the files to a new folder would lose them.
 */
function keepGameCenterData(): void {
  const legacy = path.join(app.getPath('appData'), 'Game Center');
  if (existsSync(legacy)) app.setPath('userData', legacy);
}

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0f1117',
    title: 'Game Hub',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) shell.openExternal(url);
    return { action: 'deny' };
  });
  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL']);
  else win.loadFile(path.join(__dirname, '../renderer/index.html'));
}

keepGameCenterData();

protocol.registerSchemesAsPrivileged([{ scheme: ART_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

/** Serves Steam's locally cached artwork as ghimg://steam/<appid>/<kind>. */
function registerArtProtocol(): void {
  protocol.handle(ART_SCHEME, async (req) => {
    const u = new URL(req.url);
    const [appId, kind] = u.pathname.replace(/^\//, '').split('/');
    const file = u.hostname === 'steam' ? await findSteamArt(appId, kind as ArtKind) : undefined;
    if (!file) return new Response('not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

app.whenReady().then(() => {
  registerArtProtocol();
  onLibraryUpdated((snap) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('library:updated', snap)));
  ipcMain.handle('library:get', () => getCachedLibrary());
  ipcMain.handle('library:rescan', () => scanAll());
  ipcMain.handle('settings:get', () => getSettings());
  ipcMain.handle('settings:save', (_e, s: Settings) => saveSettings(s));
  ipcMain.handle('action:run', (_e, a: Action) => runAction(a));
  ipcMain.handle('dialog:pickExe', async () => {
    const r = await dialog.showOpenDialog({
      title: 'Escolhe o executável do jogo',
      properties: ['openFile'],
      filters: [{ name: 'Programas', extensions: ['exe', 'lnk', 'bat', 'url'] }]
    });
    return r.canceled ? null : r.filePaths[0];
  });
  ipcMain.handle('accounts:status', () => accountsStatus());
  ipcMain.handle('accounts:connect', (_e, id: 'epic' | 'gog') =>
    connect(id).then(() => ({ ok: true }), errorResult)
  );
  ipcMain.handle('accounts:disconnect', (_e, id: 'epic' | 'gog') => disconnect(id));
  ipcMain.handle('accounts:steam', () => loginSteam().then((steamId) => ({ ok: true, steamId }), errorResult));
  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
