import { t as tr } from '../shared/i18n';
import { readRegTree } from './util/registry';
import { keepSteamGamesUpdated } from './steamAutoUpdate';
import { attachTrayBehaviour, setupTray } from './tray';
import { app, BrowserWindow, clipboard, dialog, ipcMain, net, protocol, screen, shell } from 'electron';
import { copyFile, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ART_SCHEME, ArtKind, findSteamArt } from './steamArt';
import { onLibraryUpdated } from './library';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { LOCAL_PLATFORMS, PLATFORM_LABELS, PlatformId, Settings } from '../shared/types';
import { forgetPlatform, getCachedLibrary, getSettings, saveSettings, scanAll } from './library';
import { launcherAccount } from './accounts/launchers';
import { isAllowedAction, keepPickedManualGames } from './actions';
import { pickDataFolder } from './dataFolder';
import { log, logFile, startLogging } from './log';
import { isGogSuccessUrl } from './accounts/gog';
import { accountsStatus, browserLoginUrl, connect, connectWithCode, disconnect, isAccountId, loginSteam } from './accounts';

// A platform that stops answering must not hold up the library forever: every request gives up after 20 s.
const baseFetch = globalThis.fetch;
globalThis.fetch = (input, init) => baseFetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(20_000) });

const errorResult = (e: unknown) => {
  console.error('[accounts]', e);
  return { ok: false, error: (e as Error).message };
};


function spawnDetached(file: string, args: string[], cwd?: string): Promise<void> {
  const child = spawn(file, args, { cwd: cwd ?? path.dirname(file), detached: true, stdio: 'ignore', windowsHide: false });
  return new Promise<void>((resolve, reject) => {
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
    child.once('error', reject);
  });
}

/** Exe that Windows runs for a link scheme, or undefined when it can't be read. */
async function protocolHandlerExe(scheme: string): Promise<string | undefined> {
  const keys = await readRegTree(`HKCR\\${scheme}\\shell\\open\\command`);
  const cmd = Object.values(keys[0]?.values ?? {})[0];
  if (!cmd) return undefined;
  return (cmd.match(/^"([^"]+)"/)?.[1] ?? cmd.match(/^(.+?\.exe)/i)?.[1])?.trim();
}

async function openUrl(url: string): Promise<void> {
  // Windows reports success even when the link points at a missing exe, so check first.
  if (url.startsWith('com.epicgames.launcher:') && process.platform === 'win32') {
    const exe = await protocolHandlerExe('com.epicgames.launcher');
    if (exe && !existsSync(exe))
      throw new Error('O launcher da Epic está avariado. Repara-o em Definições do Windows › Aplicações › Epic Games Launcher › Modificar.');
  }
  await shell.openExternal(url);
}

async function runAction(a: unknown): Promise<{ ok: boolean; error?: string }> {
  if (!isAllowedAction(a, await getCachedLibrary())) {
    console.error('[action] recusada', a);
    return { ok: false, error: 'Esta ação não é permitida.' };
  }
  try {
    if (a.kind === 'url') {
      await openUrl(a.url);
    } else if (a.kind === 'folder') {
      // openPath would also run a program, so only ever hand it a folder
      if (!(await stat(a.path).then((st) => st.isDirectory(), () => false))) throw new Error('A pasta já não existe.');
      const err = await shell.openPath(a.path);
      if (err) throw new Error(err);
    } else {
      await spawnDetached(a.path, a.args ?? [], a.cwd);
    }
    return { ok: true };
  } catch (e) {
    console.error('[action]', a, e);
    return { ok: false, error: (e as Error).message };
  }
}

/**
 * The app used to be called "Game Center". Keep using that data folder when it
 * exists: connected accounts are encrypted with a key stored in the folder's
 * "Local State", so copying the files to a new folder would lose them.
 */
let dataFolderReason = '';
function keepGameCenterData(): void {
  const pick = pickDataFolder(app.getPath('appData'), app.getPath('userData'));
  dataFolderReason = pick.reason;
  if (pick.dir !== app.getPath('userData')) app.setPath('userData', pick.dir);
}

interface WindowState { width: number; height: number; x?: number; y?: number; maximized?: boolean }
const windowStateFile = () => path.join(app.getPath('userData'), 'window-state.json');

/** Size and position from the last session, if it still fits on a connected screen. */
function loadWindowState(): WindowState {
  const def: WindowState = { width: 1400, height: 900 };
  try {
    const s = JSON.parse(readFileSync(windowStateFile(), 'utf8')) as WindowState;
    if (!(s.width >= 900 && s.height >= 600)) return def;
    const visible =
      s.x === undefined ||
      screen.getAllDisplays().some((d) => {
        const a = d.workArea;
        return s.x! + 100 > a.x && s.x! < a.x + a.width - 100 && s.y! >= a.y - 10 && s.y! < a.y + a.height - 100;
      });
    return visible ? s : { width: s.width, height: s.height, maximized: s.maximized };
  } catch {
    return def;
  }
}

function trackWindowState(win: BrowserWindow): void {
  let t: NodeJS.Timeout | undefined;
  const save = () => {
    clearTimeout(t);
    t = setTimeout(() => {
      if (win.isDestroyed() || win.isMinimized()) return;
      const b = win.getNormalBounds();
      void writeFile(windowStateFile(), JSON.stringify({ ...b, maximized: win.isMaximized() })).catch(() => undefined);
    }, 500);
  };
  win.on('resize', save);
  win.on('move', save);
  win.on('maximize', save);
  win.on('unmaximize', save);
}

function createWindow(): BrowserWindow {
  const state = loadWindowState();
  const win = new BrowserWindow({
    width: state.width,
    height: state.height,
    x: state.x,
    y: state.y,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0f1117',
    title: 'Game Hub',
    autoHideMenuBar: true,
    // No Windows title bar: the min/max/close buttons sit transparent over the app.
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: 40 },
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      // The preload only talks to the main process over IPC, so it runs sandboxed too
      sandbox: true
    }
  });
  // The window only ever shows the app itself: links that would replace it open in the browser.
  win.webContents.on('will-navigate', (e, url) => {
    const home = process.env['ELECTRON_RENDERER_URL'] ?? pathToFileURL(path.join(__dirname, '../renderer/index.html')).href;
    if (url.split('#')[0] === home.split('#')[0] || (process.env['ELECTRON_RENDERER_URL'] && url.startsWith(home))) return;
    e.preventDefault();
    if (url.startsWith('https:')) void shell.openExternal(url);
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) shell.openExternal(url);
    return { action: 'deny' };
  });
  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL']);
  else win.loadFile(path.join(__dirname, '../renderer/index.html'));
  // Errors from the window go to the log file too
  let resourceErrors = 0;
  win.webContents.on('console-message', (e) => {
    const d = e as unknown as { level?: string | number; message?: string; sourceId?: string; lineNumber?: number };
    if (d.level !== 'error' && d.level !== 3) return;
    // A blocked image repeats once per cover: write the first few, then just say how many more
    if (/^Loading the (image|media|font)|Content Security Policy|Failed to load resource/.test(d.message ?? '')) {
      resourceErrors++;
      if (resourceErrors > 3) {
        if (resourceErrors === 4) log.error('[janela] mais erros parecidos a carregar recursos; não os escrevo todos');
        return;
      }
    }
    log.error(`[janela] ${d.message} (${d.sourceId ?? ''}:${d.lineNumber ?? ''})`);
  });
  win.webContents.on('render-process-gone', (_e, d) => log.error('[janela] o processo da janela terminou:', d.reason, d.exitCode));
  win.on('unresponsive', () => log.warn('[janela] a janela deixou de responder'));
  if (state.maximized) win.maximize();
  trackWindowState(win);
  attachTrayBehaviour(win);
  void getSettings().then((s) => setupTray(win, s.minimizeToTray !== false));
  return win;
}

const applyTray = (s: Settings) => {
  const win = BrowserWindow.getAllWindows()[0];
  if (win) setupTray(win, s.minimizeToTray !== false);
};

keepGameCenterData();
// One Game Hub at a time (the lock lives in the data folder, so take it after choosing it).
// (app.exit stops right away; app.quit would still let this copy open a window)
if (!app.requestSingleInstanceLock()) app.exit(0);
startLogging();
log.info(`[dados] pasta ${app.getPath('userData')} (${dataFolderReason})`);

// Chromium sometimes leaves low-res tiles on screen (blurry sidebar/top bar) until a repaint.
app.commandLine.appendSwitch('disable-low-res-tiling');
// Chromium's own disk cache (covers, pages) is capped at 50 MB instead of growing without limit
app.commandLine.appendSwitch('disk-cache-size', String(50 * 1024 * 1024));
// GPU compositing left the window blurry at random on some PCs (seen with an RTX 5070).
// The UI is light enough to draw without the GPU; GH_GPU=1 turns it back on.
if (!process.env.GH_GPU) app.disableHardwareAcceleration();

protocol.registerSchemesAsPrivileged([{ scheme: ART_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

/** Serves Steam's locally cached artwork as ghimg://steam/<appid>/<kind>. */
const coversDir = () => path.join(app.getPath('userData'), 'covers');

function registerArtProtocol(): void {
  protocol.handle(ART_SCHEME, async (req) => {
    const u = new URL(req.url);
    const [appId, kind] = u.pathname.replace(/^\//, '').split('/');
    if (u.hostname === 'custom') {
      // Pictures the user picked: only plain file names inside the covers folder
      const name = path.basename(decodeURIComponent(u.pathname));
      const f = path.join(coversDir(), name);
      return /^[\w-]+\.(png|jpe?g|webp|gif|bmp)$/i.test(name) && existsSync(f) ? net.fetch(pathToFileURL(f).toString()) : new Response('not found', { status: 404 });
    }
    const file = u.hostname === 'steam' ? await findSteamArt(appId, kind as ArtKind) : undefined;
    if (!file) return new Response('not found', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

// Opening Game Hub again (or from the installer) brings the open window back
app.on('second-instance', () => {
  const win = BrowserWindow.getAllWindows()[0];
  if (!win) return;
  win.show();
  if (win.isMinimized()) win.restore();
  win.focus();
});
/** Programs the user chose in the file dialog this session (manual games may only use these). */
const pickedExes = new Set<string>();
ipcMain.on('app:version', (e) => (e.returnValue = app.getVersion()));

app.whenReady().then(() => {
  // Older versions kept the login pages' cookies and caches on disk; logins now use
  // in-memory sessions and the (encrypted) tokens are all we keep. Delete the old
  // folders before anything opens them.
  for (const p of ['epic-login', 'gog-login', 'steam-login', 'xbox-login'])
    void rm(path.join(app.getPath('userData'), 'Partitions', p), { recursive: true, force: true }).catch((e) =>
      console.error('[accounts] não consegui apagar a pasta de login antiga', p, e)
    );
  registerArtProtocol();
  onLibraryUpdated((snap) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.send('library:updated', snap)));
  ipcMain.handle('library:get', () => getCachedLibrary());
  ipcMain.handle('library:rescan', () => scanAll());
  ipcMain.handle('settings:get', () => getSettings());
  ipcMain.handle('settings:save', async (_e, s: Settings) => {
    const before = await getSettings();
    const manualGames = keepPickedManualGames(Array.isArray(s?.manualGames) ? s.manualGames : [], before.manualGames, pickedExes);
    const saved = await saveSettings({ ...s, manualGames });
    applyTray(saved);
    return saved;
  });
  ipcMain.handle('action:run', (_e, a: unknown) => runAction(a));
  ipcMain.handle('dialog:pickExe', async () => {
    const r = await dialog.showOpenDialog({
      title: tr('Escolhe o executável do jogo'),
      properties: ['openFile'],
      filters: [{ name: tr('Programas'), extensions: ['exe', 'lnk', 'bat', 'url'] }]
    });
    if (r.canceled || !r.filePaths[0]) return null;
    pickedExes.add(r.filePaths[0]);
    return r.filePaths[0];
  });
  ipcMain.handle('accounts:status', () => accountsStatus());
  const accountId = (id: unknown) => {
    if (!isAccountId(id)) throw new Error('Conta desconhecida');
    return id;
  };
  ipcMain.handle('accounts:connect', (_e, id: unknown) =>
    Promise.resolve().then(() => connect(accountId(id))).then(() => ({ ok: true }), errorResult)
  );
  ipcMain.handle('accounts:openBrowserLogin', (_e, id: unknown) => {
    const url = browserLoginUrl(accountId(id));
    if (!url) return { ok: false, error: 'Esta plataforma só entra numa janela da app.' };
    return shell.openExternal(url).then(() => ({ ok: true, url }), (e) => ({ ...errorResult(e), url }));
  });
  ipcMain.handle('accounts:submitCode', (_e, id: unknown, text: unknown) =>
    connectWithCode(accountId(id), String(text ?? '')).then(() => ({ ok: true }), errorResult)
  );
  ipcMain.handle('accounts:disconnect', (_e, id: unknown) => disconnect(accountId(id)));
  // While the user does the GOG login in the browser: pick up the final address as soon as they copy it.
  // Only that exact address is ever returned; anything else in the clipboard stays private.
  ipcMain.handle('accounts:clipboardLogin', async (_e, id: unknown) => {
    if (id !== 'gog') return null;
    const t = (await clipboard.readText()).trim();
    return isGogSuccessUrl(t) ? t : null;
  });
  ipcMain.handle('logs:path', () => logFile());
  ipcMain.handle('logs:open', () => shell.showItemInFolder(logFile()));
  ipcMain.handle('platform:forget', (_e, id: unknown) => {
    if (typeof id !== 'string' || !(id in PLATFORM_LABELS) || id === 'manual') throw new Error('Plataforma desconhecida');
    return forgetPlatform(id as PlatformId);
  });
  ipcMain.handle('dialog:pickImage', async () => {
    const r = await dialog.showOpenDialog({
      title: tr('Escolhe uma imagem para a capa'),
      properties: ['openFile'],
      filters: [{ name: tr('Imagens'), extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }]
    });
    if (r.canceled || !r.filePaths[0]) return null;
    // A copy inside the app's data folder, so the cover still works if the original is moved
    const src = r.filePaths[0];
    const name = `${randomUUID()}${path.extname(src).toLowerCase()}`;
    await mkdir(coversDir(), { recursive: true });
    await copyFile(src, path.join(coversDir(), name));
    return `${ART_SCHEME}://custom/${name}`;
  });
  ipcMain.handle('accounts:launcher', async (_e, id: unknown) =>
    LOCAL_PLATFORMS.includes(id as PlatformId) ? launcherAccount(id as PlatformId, await getCachedLibrary()) : { signedIn: false }
  );
  ipcMain.handle('steam:keepUpdated', async (_e, appIds?: string[]) => {
    const r = await keepSteamGamesUpdated(Array.isArray(appIds) ? appIds.map(String) : undefined).catch((e) => ({ ok: false, changed: 0, error: (e as Error).message }));
    if (r.ok && r.changed) setTimeout(() => void scanAll(), 15000);
    return r;
  });
  ipcMain.handle('accounts:steam', () => loginSteam().then((steamId) => ({ ok: true, steamId }), errorResult));
  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
