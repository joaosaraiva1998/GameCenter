// Entry point for the PC interface test (see test/pc/README.md).
// Runs Game Hub's real main process, but:
//  1. points it at a throw-away data folder (GH_TEST_APPDATA), never the real one;
//  2. replaces every IPC handler with side effects (launch/install/open folder, Steam restart,
//     account logins, file picker) with a recorder, before the app registers them;
//  3. turns shell.openExternal / shell.openPath into recorders too.
// Nothing can start a game, restart Steam or open a launcher from this process.
const path = require('node:path');
const os = require('node:os');
const { app, ipcMain, shell } = require('electron');

const dir = process.env.GH_TEST_APPDATA;
if (!dir || !path.resolve(dir).startsWith(path.resolve(os.tmpdir()))) {
  console.error('[test:pc] GH_TEST_APPDATA must be a folder inside the temp directory; refusing to start.');
  process.exit(2);
}
app.setPath('appData', dir);
app.setPath('userData', path.join(dir, 'Game Center'));

globalThis.__actions = [];
globalThis.__failPrefixes = [];
const record = (a) => (globalThis.__actions.push(a), a);
const STUBS = {
  'action:run': (_e, a) => {
    record(a);
    const target = a.url ?? a.path ?? '';
    return globalThis.__failPrefixes.some((p) => target.startsWith(p)) ? { ok: false, error: 'stub failure' } : { ok: true };
  },
  'steam:keepUpdated': (_e, ids) => (record({ kind: 'steamKeepUpdated', ids: ids ?? null }), { ok: true, changed: ids?.length ?? 2 }),
  'accounts:connect': (_e, id) => (record({ kind: 'connect', id }), { ok: false, error: 'stub' }),
  'accounts:disconnect': (_e, id) => (record({ kind: 'disconnect', id }), {}),
  'accounts:steam': () => (record({ kind: 'steamLogin' }), { ok: false, error: 'stub' }),
  'accounts:openBrowserLogin': (_e, id) => (record({ kind: 'openBrowserLogin', id }), { ok: true }),
  // Never record the pasted text itself: login codes are secrets.
  'accounts:submitCode': (_e, id, text) => (record({ kind: 'submitCode', id, length: String(text ?? '').length }), { ok: false, error: 'stub' })
};
// Only these channels keep the app's real handler (they read/write the temp data folder or scan).
// Any other channel, including ones added later, gets a recorder, so a new feature can never
// reach the outside world from this test until it is reviewed and added here.
// accounts:launcher only reads the launchers' account NAME files (no tokens), so it stays real.
// accounts:clipboardLogin only returns the clipboard if it is exactly a GOG login-success address.
// platform:forget only deletes that platform's entries from the (temp) data folder.
// dialog:pickImage copies a picked picture into the (temp) covers folder; the native file dialog is
// replaced below, so no window opens: it "picks" GH_TEST_PICK_IMAGE, or cancels.
// logs:path only returns where the (temp) log file is; logs:open stays a recorder (would open Explorer).
// dialog:pickExe is real too (the dialog is replaced): it "picks" GH_TEST_PICK_EXE, or cancels.
const REAL = new Set(['library:get', 'library:rescan', 'settings:get', 'settings:save', 'accounts:status', 'accounts:launcher', 'accounts:clipboardLogin', 'platform:forget', 'dialog:pickImage', 'dialog:pickExe', 'logs:path']);
const { dialog } = require('electron');
dialog.showOpenDialog = async (...args) => {
  const title = (args.find((a) => a && a.title) ?? {}).title ?? '';
  const pick = /execut/i.test(title) ? process.env.GH_TEST_PICK_EXE : process.env.GH_TEST_PICK_IMAGE;
  record({ kind: 'openDialog', title, picked: !!pick });
  return pick ? { canceled: false, filePaths: [pick] } : { canceled: true, filePaths: [] };
};
// Programs are never started from the test: child_process.spawn (used only to run a game's .exe)
// becomes a recorder that pretends the program started.
const childProcess = require('node:child_process');
const { EventEmitter } = require('node:events');
childProcess.spawn = (file, args) => {
  record({ kind: 'spawn', file, args: args ?? [] });
  const fake = new EventEmitter();
  fake.unref = () => fake;
  setImmediate(() => fake.emit('spawn'));
  return fake;
};
// GH_TEST_REAL_ACTIONS=1: the app's real action:run (with its allowlist) runs; links and folders still
// only reach the shell recorders below and programs only reach the spawn recorder above.
if (process.env.GH_TEST_REAL_ACTIONS === '1') {
  delete STUBS['action:run'];
  REAL.add('action:run');
}
// GH_TEST_LOGIN_WINDOW=1: let "Entrar" open the platform's real login page in an app window, to check
// it opens and that closing it is harmless. Nothing is typed; a token could only land in the temp folder.
if (process.env.GH_TEST_LOGIN_WINDOW === '1') {
  delete STUBS['accounts:connect'];
  REAL.add('accounts:connect');
}
// Wrappers around real handlers, for checks that need to see or fake their data.
globalThis.__fakeAccounts = null; // e.g. { epic: { displayName: 'Teste', accountId: 'x' } } to show a connected row
const WRAP = {
  // Records only the shape of what is saved; a key's value is never kept.
  'settings:save': (fn) => async (e, s) => {
    record({ kind: 'settingsSave', steamApiKey: s?.steamApiKey === undefined ? 'unchanged' : s.steamApiKey === '' ? 'empty' : 'set', steamId: s?.steamId === undefined ? 'unchanged' : s.steamId === '' ? 'empty' : 'set' });
    return fn(e, s);
  },
  'accounts:status': (fn) => async (e, ...a) => ({ ...(await fn(e, ...a)), ...(globalThis.__fakeAccounts ?? {}) })
};
const realHandle = ipcMain.handle.bind(ipcMain);
ipcMain.handle = (channel, fn) =>
  realHandle(
    channel,
    STUBS[channel] ??
      (REAL.has(channel) ? (WRAP[channel] ? WRAP[channel](fn) : fn) : (_e, ...args) => (record({ kind: 'unreviewed', channel, args: args.length }), { ok: false, error: 'stub' }))
  );
shell.openExternal = async (url) => void record({ kind: 'openExternal', url });
shell.openPath = async (p) => (record({ kind: 'openPath', path: p }), '');

console.log('[test:pc] data folder', app.getPath('userData'));
require(path.join(__dirname, '..', '..', 'out', 'main', 'index.js'));
