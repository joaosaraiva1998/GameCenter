// npm run test:pc — interface test of the real app on this PC (Windows).
// 1. Copies library.json / settings.json / metadata.json from the real data folder into a new
//    temp folder (the real folder is only read; connected-account tokens are NOT copied).
// 2. Starts Game Hub from the built files (out/) through test/pc/isolate.cjs.
// 3. Runs test/pc/smoke.mjs against it, then closes it and deletes the temp folder.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const electron = path.join(root, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
if (!existsSync(path.join(root, 'out', 'main', 'index.js'))) {
  console.error('out/ is missing: run "npm run build" first (npm run test:pc does it for you).');
  process.exit(1);
}

const tmp = mkdtempSync(path.join(tmpdir(), 'gamehub-test-'));
const data = path.join(tmp, 'Game Center');
mkdirSync(data);
// Copy from whichever data folder the installed app uses now (the newest one)
const newest = (d) => Math.max(0, ...['settings.json', 'library.json'].map((f) => (existsSync(path.join(d, f)) ? statSync(path.join(d, f)).mtimeMs : 0)));
const real = ['Game Hub', 'Game Center'].map((n) => path.join(process.env.APPDATA ?? '', n)).sort((a, b) => newest(b) - newest(a))[0];
console.log(`Test copy made from ${real}`);
for (const f of ['library.json', 'settings.json', 'metadata.json']) {
  if (existsSync(path.join(real, f))) copyFileSync(path.join(real, f), path.join(data, f));
}
// The copy starts with no launcher linked, so the Ligar flow can be tested from scratch, and in
// Portuguese, because the checks look for the Portuguese text.
const sf = path.join(data, 'settings.json');
if (existsSync(sf)) {
  const s = JSON.parse(readFileSync(sf, 'utf8'));
  delete s.linkedPlatforms;
  s.language = 'pt';
  writeFileSync(sf, JSON.stringify(s, null, 2));
}

const env = {
  ...process.env,
  GH_TEST_APPDATA: tmp,
  GH_TEST_MAIN_PORT: process.env.GH_TEST_MAIN_PORT ?? '9230',
  GH_TEST_RENDERER_PORT: process.env.GH_TEST_RENDERER_PORT ?? '9333'
};
// Always load the built renderer, never a dev server.
delete env.ELECTRON_RENDERER_URL;
delete env.GH_GPU;

const app = spawn(electron, [`--inspect=${env.GH_TEST_MAIN_PORT}`, `--remote-debugging-port=${env.GH_TEST_RENDERER_PORT}`, path.join(here, 'isolate.cjs')], {
  cwd: root,
  env,
  stdio: ['ignore', 'ignore', 'pipe']
});
let appErr = '';
app.stderr.on('data', (b) => (appErr += b));

const test = spawn(process.execPath, [path.join(here, 'smoke.mjs')], { cwd: root, env, stdio: 'inherit' });
const code = await new Promise((res) => test.on('exit', res));

app.kill();
await new Promise((r) => setTimeout(r, 1500));
if (process.platform === 'win32') spawn('taskkill', ['/PID', String(app.pid), '/T', '/F'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1000));
try { rmSync(tmp, { recursive: true, force: true }); } catch { /* still locked: the OS temp cleanup will remove it */ }
const appErrors = appErr.split('\n').filter((l) => /Error|Unhandled/.test(l) && !/disk_cache|gpu_disk_cache|Gpu Cache/.test(l));
if (appErrors.length) console.log('\nmain process errors:\n' + appErrors.slice(0, 10).join('\n'));
process.exit(code ?? 1);
