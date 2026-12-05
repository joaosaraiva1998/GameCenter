// Interface test for Game Hub on a real Windows PC (started by test/pc/run.mjs).
// Drives the real app window through the Chrome DevTools Protocol. The app runs with a
// throw-away data folder and with every side-effect action replaced by a recorder
// (test/pc/isolate.cjs), so nothing is launched, installed or restarted.
import { connect, targets } from './cdp.mjs';

const RENDERER_PORT = Number(process.env.GH_TEST_RENDERER_PORT ?? 9333);
const MAIN_PORT = Number(process.env.GH_TEST_MAIN_PORT ?? 9230);
const DATA_DIR = process.env.GH_TEST_APPDATA;
const results = [];
const ok = (name, pass, info = '') => { results.push({ name, pass: !!pass, info }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- main process: make sure isolate.cjs is in charge ----------
const mainT = await targets(MAIN_PORT);
const main = await connect(mainT[0].webSocketDebuggerUrl);
await main.send('Runtime.enable');
let isolated = false;
for (let i = 0; i < 60 && !isolated; i++) {
  isolated = await main.evaluate(`Array.isArray(globalThis.__actions) && process.mainModule.require('electron').app.getPath('userData')`).catch(() => false);
  if (!isolated) await sleep(250);
}
if (!isolated || !DATA_DIR || !String(isolated).toLowerCase().startsWith(DATA_DIR.toLowerCase())) { console.log('NOT ISOLATED, aborting:', isolated); process.exit(2); }
console.log('test data folder:', isolated);
// shell.openExternal/openPath calls (window links) are recorded too but are not app actions
// settings saves are kept apart (favourites, last played… save settings all the time)
const savedSettings = [];
const actions = async () => {
  const all = JSON.parse(await main.evaluate('JSON.stringify(globalThis.__actions.splice(0))'));
  savedSettings.push(...all.filter((x) => x.kind === 'settingsSave'));
  return all.filter((x) => x.kind !== 'settingsSave');
};
const saves = async () => { await actions(); return savedSettings.splice(0); };
const fakeAccounts = (v) => main.evaluate(`globalThis.__fakeAccounts = ${JSON.stringify(v)}; true`);
const failPrefixes = (arr) => main.evaluate(`globalThis.__failPrefixes = ${JSON.stringify(arr)}; true`);

// ---------- renderer ----------
let pages = [];
for (let i = 0; i < 80 && !pages.length; i++) { pages = (await targets(RENDERER_PORT)).filter((t) => t.type === 'page' && /^(https?|file):/.test(t.url)); if (!pages.length) await sleep(500); }
const r = await connect(pages[0].webSocketDebuggerUrl);
await r.send('Runtime.enable');
const consoleErrors = [];
r.on((m) => {
  if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') consoleErrors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const ev = (js) => r.evaluate(js);
for (let i = 0; i < 120; i++) { if (await ev(`document.readyState === 'complete' && !!document.querySelector('.rail')`).catch(() => false)) break; await sleep(500); }
await ev(`(() => {
  window.__t = {
    q: (s) => document.querySelector(s), qa: (s) => [...document.querySelectorAll(s)],
    byText: (sel, txt) => [...document.querySelectorAll(sel)].find((e) => e.textContent.trim().includes(txt)),
    click: (el) => { if (!el) throw new Error('element not found'); el.click(); return true; },
    type: (el, v) => { const s = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); },
    key: (k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })),
    toast: () => document.querySelector('.toast')?.textContent ?? null,
  };
  window.confirm = () => true;
  return true;
})()`);
const wait = async (js, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(js)) return true; await sleep(150); } return false; };
const nav = async (label) => { await ev(`__t.click(__t.byText('.rail > button', ${JSON.stringify(label)}))`); await sleep(400); };
// waits until the first scan finishes
await wait(`!!document.querySelector('.rail') && !__t.byText('.rail > button', 'A atualizar')`, 90000);
await sleep(800);

// --- library data straight from the app (what the UI should show)
const lib = JSON.parse(await ev(`window.gameCenter.getLibrary().then((l) => JSON.stringify(l.results.flatMap((r) => r.games)))`));
const settings = JSON.parse(await ev(`window.gameCenter.getSettings().then(JSON.stringify)`));
const hiddenSet = new Set(settings.hidden ?? []);
const visible = lib.filter((g) => !hiddenSet.has(g.id));
ok('library loaded', visible.length > 0, `${visible.length} visible games, ${lib.length} total`);

let a;
const ONLY = (process.env.GH_TEST_ONLY ?? '').split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
if (ONLY.length) console.log('only:', ONLY.join(', '));
if (want('base')) {
// ---------- 1. shell / navigation ----------
await nav('Início');
ok('Início: hero shown', await ev(`!!document.querySelector('.hero')`));
const rows = await ev(`__t.qa('.row-section h2').map((h) => h.textContent)`);
ok('Início: rows shown', rows.length >= 2, rows.join(', '));
const pending = visible.filter((g) => g.installed && (g.update?.status === 'available' || g.update?.status === 'paused'));
const banner = await ev(`__t.q('.update-banner')?.textContent ?? ''`);
ok('Início: update banner count', pending.length === 0 ? !banner : banner.includes(String(pending.length)), banner || 'no banner');
const railOpen0 = await ev(`__t.q('.rail').classList.contains('open')`);
await ev(`__t.click(__t.q('.rail-top'))`); await sleep(300);
ok('sidebar toggles', (await ev(`__t.q('.rail').classList.contains('open')`)) !== railOpen0);
await ev(`__t.click(__t.q('.rail-top'))`); await sleep(300);
ok('sidebar toggles back', (await ev(`__t.q('.rail').classList.contains('open')`)) === railOpen0);
await nav('Biblioteca');
ok('nav: Biblioteca', await ev(`__t.q('.library-head h1')?.textContent === 'Biblioteca'`));
await nav('Atualizações');
ok('nav: Atualizações', await ev(`__t.q('.library-head h1')?.textContent === 'Atualizações'`));
await nav('Início');

// ---------- 2. library + filters ----------
await nav('Biblioteca');
// reset filters through the drawer "Limpar" so we start clean
await ev(`__t.click(__t.q('.dd-toggle'))`); await sleep(200);
await ev(`(() => { const b = __t.byText('.drawer-btn', 'Limpar'); if (b && !b.disabled) b.click(); return true; })()`); await sleep(200);
await ev(`__t.click(__t.byText('.drawer-btn', 'Aplicar'))`); await sleep(300);
const totalShown = async () => Number((await ev(`__t.byText('.filter-row .muted.small', 'jogos')?.textContent ?? ''`)).match(/\d+/)?.[0]);
const tileCount = async () => ev(`__t.qa('.library > .grid > *').length`);
ok('library: count = visible games', (await totalShown()) === visible.length && (await tileCount()) === visible.length, `${await totalShown()} shown / ${await tileCount()} tiles / ${visible.length} expected`);

const openDd = async (label) => { await ev(`__t.click(__t.qa('.filter-row .dd-btn').find((b) => b.textContent.startsWith(${JSON.stringify(label)})))`); await sleep(200); };
const ddItems = async () => ev(`__t.qa('.dd-menu .dd-item').map((b) => ({ t: b.querySelector('.grow')?.textContent, n: Number(b.querySelector('.dd-count')?.textContent ?? NaN), on: b.classList.contains('on') }))`);
const pickDd = async (txt) => { await ev(`__t.click(__t.qa('.dd-menu .dd-item').find((b) => b.querySelector('.grow')?.textContent === ${JSON.stringify(txt)}))`); await sleep(300); };
const closeDd = async () => { await ev(`document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); true`); await sleep(150); };

// platform
await openDd('Plataforma');
const plats = await ddItems();
ok('filter: platform options with counts', plats.length > 0 && plats.every((p) => Number.isFinite(p.n)), plats.map((p) => `${p.t} ${p.n}`).join(', '));
const steamOpt = plats.find((p) => p.t === 'Steam');
if (steamOpt) {
  await pickDd('Steam'); await closeDd();
  const shown = await totalShown();
  const steamExpected = visible.filter((g) => g.platform === 'steam').length;
  ok('filter: platform Steam count', shown === steamOpt.n && shown === steamExpected && (await tileCount()) === shown, `${shown} shown, option said ${steamOpt.n}, data ${steamExpected}`);
  ok('filter: only Steam tiles', await ev(`__t.qa('.grid .tile-platform').every((e) => e.classList.contains('steam'))`));
  ok('filter: pill shows (1)', await ev(`__t.qa('.filter-row .dd-btn').some((b) => b.textContent.startsWith('Plataforma (1)') && b.classList.contains('active'))`));
}
// genres with platform filter active: each genre count must equal the result after picking it
await openDd('Géneros');
const gens = await ddItems();
let genreOk = true, genreInfo = [];
for (const g of gens.slice(0, 4)) {
  await pickDd(g.t);
  const shown = await totalShown();
  if (shown !== g.n) { genreOk = false; }
  genreInfo.push(`${g.t}: ${g.n}→${shown}`);
  await pickDd(g.t); // unpick (menu stays open for multi)
}
ok('filter: genre counts match results (with platform filter)', gens.length > 0 && genreOk, genreInfo.join('; '));
await closeDd();
// status
await openDd('Estado');
await pickDd('Instalados');
const instExpected = visible.filter((g) => g.installed && (!steamOpt || g.platform === 'steam')).length;
ok('filter: Estado Instalados', (await totalShown()) === instExpected, `${await totalShown()} vs ${instExpected}`);
ok('filter: Estado pill label', await ev(`__t.qa('.filter-row .dd-btn').some((b) => b.textContent.includes('Estado: Instalados'))`));
await openDd('Estado'); await pickDd('Todos');
// clear platform
await openDd('Plataforma'); await ev(`__t.click(__t.q('.dd-menu .dd-clear'))`); await sleep(200); await closeDd();
ok('filter: cleared back to all', (await totalShown()) === visible.length);

// sort
const titles = async () => ev(`__t.qa('.grid .tile-caption .title, .grid .list-row .title').map((e) => e.textContent)`);
await openDd('Nome'); await pickDd('Nome (Z–A)');
let t = await titles();
const sortedDesc = [...t].sort((a, b) => b.localeCompare(a, 'pt'));
ok('sort: Z–A', t.length > 1 && t.slice(0, 10).join('|') === sortedDesc.slice(0, 10).join('|'), t.slice(0, 3).join(', '));
await openDd('Nome'); await pickDd('Nome (A–Z)');
t = await titles();
ok('sort: A–Z', t.slice(0, 10).join('|') === [...t].sort((a, b) => a.localeCompare(b, 'pt')).slice(0, 10).join('|'), t.slice(0, 3).join(', '));

// view modes
for (const [title, cls] of [['Mosaicos pequenos', 'compact'], ['Lista', 'list'], ['Mosaicos', 'grid']]) {
  await ev(`__t.click(__t.q('.segmented button[title="${title}"]'))`); await sleep(250);
  ok(`view: ${cls}`, await ev(`__t.q('.grid').classList.contains('${cls}')`));
}
// drawer filters
await ev(`__t.click(__t.q('.dd-toggle'))`); await sleep(200);
ok('drawer: opens', await ev(`!!__t.q('.filter-drawer')`));
await ev(`__t.click(__t.qa('.filter-drawer .dd-btn').find((b) => b.textContent.startsWith('Tamanho')))`); await sleep(150);
await pickDd('Mais de 50 GB');
const bigExpected = visible.filter((g) => (g.sizeBytes ?? 0) > 50e9).length;
ok('drawer: size > 50 GB', (await totalShown()) === bigExpected, `${await totalShown()} vs ${bigExpected}`);
await ev(`__t.click(__t.byText('.drawer-btn', 'Limpar'))`); await sleep(200);
ok('drawer: Limpar resets', (await totalShown()) === visible.length);
await ev(`__t.click(__t.q('.drawer-close'))`); await sleep(200);
ok('drawer: closes', await ev(`!__t.q('.filter-drawer')`));
ok('filters persisted', await ev(`!!localStorage.getItem('gc.filters')`));

// search
const term = (visible.find((g) => g.title.length > 4)?.title ?? 'a').split(' ')[0];
await nav('Início');
await ev(`__t.type(__t.q('.search input'), ${JSON.stringify(term)})`); await sleep(400);
ok('search: jumps to Biblioteca', await ev(`__t.q('.library-head h1')?.textContent === 'Biblioteca'`));
const searchTiles = await titles();
ok('search: results match term', searchTiles.length > 0 && searchTiles.every((x) => x.toLowerCase().includes(term.toLowerCase())) , `"${term}" → ${searchTiles.length}`);
await ev(`__t.type(__t.q('.search input'), '')`); await sleep(300);
ok('search: cleared', (await totalShown()) === visible.length);

// ---------- 3. details ----------
const installedGame = visible.find((g) => g.installed && g.launch);
const notInstalledGame = visible.find((g) => !g.installed && g.install);
await ev(`__t.click(__t.byText('.grid .tile', ${JSON.stringify(installedGame.title)}))`); await sleep(400);
ok('details: opens with title', await ev(`__t.q('.details h1')?.textContent === ${JSON.stringify(installedGame.title)}`), installedGame.title);
ok('details: facts listed', (await ev(`__t.qa('.facts dt').length`)) >= 2);
await ev(`__t.key('Escape')`); await sleep(300);
ok('details: Escape closes', await ev(`!__t.q('.details')`));
await ev(`__t.click(__t.byText('.grid .tile', ${JSON.stringify(installedGame.title)}))`); await sleep(300);
await ev(`__t.click(__t.q('.details-close'))`); await sleep(300);
ok('details: ✕ closes', await ev(`!__t.q('.details')`));

// favorites (and revert)
const wasFav = (settings.favorites ?? []).includes(installedGame.id);
await ev(`__t.click(__t.byText('.grid .tile', ${JSON.stringify(installedGame.title)}))`); await sleep(300);
await ev(`__t.click(__t.byText('.details-actions button', 'avorito'))`); await sleep(400);
const favToast = await ev(`__t.toast()`);
let s2 = JSON.parse(await ev(`window.gameCenter.getSettings().then(JSON.stringify)`));
ok('favorite: toggles + saved', (s2.favorites ?? []).includes(installedGame.id) !== wasFav && !!favToast, favToast);
await ev(`__t.click(__t.byText('.details-actions button', 'avorito'))`); await sleep(400);
s2 = JSON.parse(await ev(`window.gameCenter.getSettings().then(JSON.stringify)`));
ok('favorite: toggles back', (s2.favorites ?? []).includes(installedGame.id) === wasFav);

// hide (and revert)
await ev(`__t.click(__t.byText('.details-links button', 'Ocultar jogo'))`); await sleep(400);
await ev(`__t.key('Escape')`); await sleep(300);
ok('hide: game leaves the library', (await totalShown()) === visible.length - 1);
await openDd('Estado'); await pickDd('Ocultos');
ok('hide: listed under Ocultos', await ev(`!!__t.byText('.grid .tile', ${JSON.stringify(installedGame.title)})`));
await ev(`__t.click(__t.byText('.grid .tile', ${JSON.stringify(installedGame.title)}))`); await sleep(300);
await ev(`__t.click(__t.byText('.details-links button', 'Mostrar na biblioteca'))`); await sleep(400);
await ev(`__t.key('Escape')`); await sleep(200);
await openDd('Estado'); await pickDd('Todos');
ok('hide: restored', (await totalShown()) === visible.length);

// ---------- 4. actions (stubbed: nothing really starts) ----------
await actions();
await ev(`__t.click(__t.byText('.grid .tile', ${JSON.stringify(installedGame.title)}))`); await sleep(300);
await ev(`__t.click(__t.byText('.details-actions button', 'Jogar'))`); await sleep(500);
a = await actions();
ok('Jogar sends the launch action', a.length === 1 && JSON.stringify(a[0]) === JSON.stringify(installedGame.launch), JSON.stringify(a[0]));
ok('Jogar toast', (await ev(`__t.toast()`))?.startsWith('A iniciar'), await ev(`__t.toast()`));
if (installedGame.installPath) {
  await ev(`__t.click(__t.byText('.details-links button', 'Abrir pasta'))`); await sleep(400);
  a = await actions();
  ok('Abrir pasta sends folder action', a[0]?.kind === 'folder' && a[0].path === installedGame.installPath, JSON.stringify(a[0]));
}
await ev(`__t.key('Escape')`); await sleep(200);

// launch fallback: Cyberpunk-style game with a broken launcher URL
const fbGame = visible.find((g) => g.installed && g.launch?.kind === 'url' && g.launchFallback);
if (fbGame) {
  await failPrefixes([fbGame.launch.url.split(':')[0]]);
  await ev(`__t.type(__t.q('.search input'), ${JSON.stringify(fbGame.title)})`); await sleep(400);
  await ev(`__t.click(__t.byText('.grid .tile', ${JSON.stringify(fbGame.title)}))`); await sleep(300);
  await ev(`__t.click(__t.byText('.details-actions button', 'Jogar'))`); await sleep(600);
  a = await actions();
  ok(`launch fallback (${fbGame.title})`, a.length === 2 && a[0].kind === 'url' && a[1].kind === 'exe' && a[1].path === fbGame.launchFallback.path, a.map((x) => x.kind + ':' + (x.url ?? x.path)).join(' → '));
  ok('launch fallback toast says starting', (await ev(`__t.toast()`))?.startsWith('A iniciar'), await ev(`__t.toast()`));
  await failPrefixes([]);
  await ev(`__t.key('Escape')`); await sleep(200);
  await ev(`__t.type(__t.q('.search input'), '')`); await sleep(300);
} else ok('launch fallback', false, 'no game with launchFallback in this library');

// install from details
if (notInstalledGame) {
  await ev(`__t.type(__t.q('.search input'), ${JSON.stringify(notInstalledGame.title)})`); await sleep(400);
  await ev(`__t.click(__t.byText('.grid .tile', ${JSON.stringify(notInstalledGame.title)}))`); await sleep(300);
  await ev(`__t.click(__t.byText('.details-actions button', 'Instalar'))`); await sleep(400);
  a = await actions();
  ok('Instalar sends the install action', JSON.stringify(a[0]) === JSON.stringify(notInstalledGame.install), JSON.stringify(a[0]));
  await ev(`__t.key('Escape')`); await sleep(200);
  await ev(`__t.type(__t.q('.search input'), '')`); await sleep(300);
}

// tile context menu
await ev(`(() => { const el = __t.q('.grid .tile'); el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 300 })); return true; })()`); await sleep(300);
const menuItems = await ev(`__t.qa('.menu button').map((b) => b.textContent)`);
ok('tile: right-click menu', menuItems.includes('Ver detalhes'), menuItems.join(' | '));
await ev(`document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); true`); await sleep(200);

// ---------- 5. Início cards ----------
await nav('Início');
const cardInst = await ev(`(() => { const c = __t.qa('.row-section').find((s) => s.querySelector('h2')?.textContent ?.endsWith('Por Instalar'))?.querySelector('.card'); if (!c) return null; return { title: c.querySelector('.card-title').textContent, disabled: c.querySelector('.card-play').disabled }; })()`);
if (cardInst) {
  await ev(`__t.click(__t.qa('.row-section').find((s) => s.querySelector('h2')?.textContent ?.endsWith('Por Instalar')).querySelector('.card .card-play'))`); await sleep(500);
  a = await actions();
  const openedDetails = await ev(`!!__t.q('.details')`);
  ok('Início "Por instalar" card button installs (not details)', a.length === 1 && a[0] && !openedDetails, `${cardInst.title}: button disabled=${cardInst.disabled}, action=${JSON.stringify(a[0] ?? null)}, details opened=${openedDetails}`);
  if (openedDetails) { await ev(`__t.key('Escape')`); await sleep(200); }
}
ok('Início cards: favourite star on every card', await ev(`__t.qa('.card').length > 0 && __t.qa('.card').every((c) => c.querySelector('.card-fav'))`));
const favId = await ev(`(() => { const c = __t.q('.card'); __t.click(c.querySelector('.card-fav')); return c.querySelector('.card-title').textContent; })()`); await sleep(500);
const favToast2 = await ev('__t.toast()'); const detailsAfterStar = await ev(`!!__t.q('.details')`);
ok('Início card star toggles favourite (no details)', !!favToast2 && favToast2.includes('favoritos') && !detailsAfterStar, favToast2);
if (detailsAfterStar) { await ev(`__t.key('Escape')`); await sleep(200); }
await ev(`__t.click(__t.qa('.card').find((c) => c.querySelector('.card-title').textContent === ${JSON.stringify(favId)})?.querySelector('.card-fav'))`).catch(() => {}); await sleep(500);
// arrows only matter on a row that is wider than the window
const rowIdx = await ev(`__t.qa('.row-section').findIndex((s) => { const r = s.querySelector('.row-scroll'); return r && r.scrollWidth > r.clientWidth + 10; })`);
if (rowIdx >= 0) {
  // Smooth scrolling doesn't animate while the test window is behind other windows, so
  // record the scrollBy request instead of waiting for scrollLeft to move.
  await ev(`(() => { const r = __t.qa('.row-section')[${rowIdx}].querySelector('.row-scroll'); r.scrollBy = (o) => { window.__scrolled = o; }; return true; })()`);
  await ev(`__t.click(__t.qa('.row-section')[${rowIdx}].querySelector('.row-nav button[aria-label="Seguinte"]'))`); await sleep(200);
  const req = await ev(`window.__scrolled ?? null`);
  ok('Início row arrows scroll', req && req.left > 0, JSON.stringify(req));
} else ok('Início row arrows scroll (no row wider than the window)', true);
await ev(`__t.click(__t.byText('.row-section .link', 'Ver todos'))`); await sleep(300);
ok('Início "Ver todos" opens Biblioteca filtered', await ev(`__t.q('.library-head h1')?.textContent === 'Biblioteca'`));
// reset the status filter "Ver todos" set
await openDd('Estado'); await pickDd('Todos');
await nav('Início');
await ev(`__t.click(__t.q('.hero .btn-play, .hero button'))`); await sleep(400);
a = await actions();
ok('Início hero Jogar sends launch', a[0]?.kind !== undefined, JSON.stringify(a[0] ?? null));

// ---------- 6. Atualizações ----------
await nav('Atualizações');
const updRows = await ev(`__t.qa('.list-row').length`);
ok('Atualizações: lists installed games', updRows > 0, `${updRows} rows`);
const upBtn = await ev(`!!__t.byText('.list-row .btn-update', 'Atualizar')`);
if (upBtn) {
  const firstPending = visible.filter((g) => g.installed && (g.update?.status === 'available' || g.update?.status === 'paused')).sort((x, y) => x.title.localeCompare(y.title, 'pt'))[0];
  await ev(`__t.click(__t.byText('.list-row .btn-update', 'Atualizar'))`); await sleep(400);
  a = await actions();
  const exp = firstPending?.platform === 'steam' ? a[0]?.kind === 'steamKeepUpdated' && JSON.stringify(a[0].ids) === JSON.stringify([firstPending.platformGameId]) : JSON.stringify(a[0]) === JSON.stringify(firstPending?.updateAction);
  ok('Atualizações: row Atualizar (' + firstPending?.title + ')', a.length === 1 && exp, JSON.stringify(a[0]) + ' · toast: ' + (await ev('__t.toast()')));
}
if (await ev(`!!__t.byText('.library-head button', 'Abrir transferências')`)) {
  await ev(`__t.click(__t.byText('.library-head button', 'Abrir transferências'))`); await sleep(400);
  a = await actions();
  ok('Atualizações: Abrir transferências → steam://nav/downloads', a[0]?.url === 'steam://nav/downloads', a[0]?.url);
}
if (await ev(`!!__t.byText('.library-head button', 'Atualizar tudo')`)) {
  await ev(`__t.click(__t.byText('.library-head button', 'Atualizar tudo'))`); await sleep(600);
  a = await actions();
  ok('Atualizações: Atualizar tudo agora calls steam:keepUpdated', a.some((x) => x.kind === 'steamKeepUpdated'), await ev(`__t.toast()`));
}

} // end base
if (want('contas')) {
// ---------- 7. dialogs ----------
await ev(`__t.click(__t.byText('.rail > button', 'Definições'))`); await sleep(400);
ok('Definições opens', await ev(`!!__t.q('.overlay')`));
await ev(`(() => { const b = __t.qa('.overlay button').find((b) => /Cancelar|Fechar|✕/.test(b.textContent)); if (b) b.click(); else __t.q('.overlay')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); return true; })()`); await sleep(300);
ok('Definições closes', await ev(`!__t.q('.overlay')`));
// Definições: tray option (saved in the temp copy, then put back)
await ev(`__t.click(__t.byText('.rail > button', 'Definições'))`); await sleep(400);
const trayBox = `__t.qa('.overlay label').find((l) => l.textContent.includes('área de notificação'))?.querySelector('input[type=checkbox]')`;
ok('Definições: tray checkbox exists', await ev(`!!${trayBox}`));
if (await ev(`!!${trayBox}`)) {
  const tray0 = await ev(`${trayBox}.checked`);
  await ev(`${trayBox}.click(); true`); await sleep(150);
  await ev(`__t.click(__t.byText('.overlay button', 'Guardar'))`); await sleep(800);
  let st = JSON.parse(await ev(`window.gameCenter.getSettings().then(JSON.stringify)`));
  ok('Definições: tray option saved', (st.minimizeToTray !== false) === !tray0, `minimizeToTray=${st.minimizeToTray !== false}`);
  await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000);
  await ev(`__t.click(__t.byText('.rail > button', 'Definições'))`); await sleep(400);
  await ev(`${trayBox}.click(); true`); await sleep(150);
  await ev(`__t.click(__t.byText('.overlay button', 'Guardar'))`); await sleep(800);
  st = JSON.parse(await ev(`window.gameCenter.getSettings().then(JSON.stringify)`));
  ok('Definições: tray option put back', (st.minimizeToTray !== false) === tray0);
  await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000);
}

// Contas
await actions();
await ev(`__t.click(__t.byText('.rail > button', 'Contas'))`); await sleep(500);
ok('Contas opens', await ev(`!!__t.q('.overlay')`));
const rowText = (name) => ev(`__t.qa('.overlay .account').find((a) => a.querySelector('.account-name')?.textContent === ${JSON.stringify(name)})?.innerText.replace(/\\n/g, ' / ') ?? null`);
for (const name of ['Steam', 'Epic Games', 'GOG', 'Xbox / Microsoft Store', 'EA app', 'Ubisoft Connect', 'Battle.net', 'Outros launchers (ex.: Hytale)']) {
  const t = await rowText(name);
  ok(`Contas: row "${name}"`, !!t, t ?? 'missing');
}
// Launcher accounts (EA, Ubisoft, Battle.net, Hytale): Ligar → confirmation with the session found
// on this PC (names only; emails masked) → nothing linked until "Ligar esta conta".
const linkedNow = async () => JSON.parse(await ev(`window.gameCenter.getSettings().then(JSON.stringify)`)).linkedPlatforms ?? [];
const LAUNCHERS = [['EA app', 'ea'], ['Ubisoft Connect', 'ubisoft'], ['Battle.net', 'battlenet'], ['Outros launchers (ex.: Hytale)', 'other']];
const rowSel = (name) => `__t.qa('.overlay .account').find((a) => a.querySelector('.account-name')?.textContent === ${JSON.stringify(name)})`;
const launcherSeen = {};
ok('Launchers: nothing linked at the start of the copy', (await linkedNow()).length === 0, JSON.stringify(await linkedNow()));
for (const [name, p] of LAUNCHERS) {
  const hasBtn = await ev(`!!([...(${rowSel(name)})?.querySelectorAll('button') ?? []].find((b) => b.textContent.trim() === 'Ligar' && !b.disabled))`);
  if (!hasBtn) { ok(`${name}: Ligar`, true, 'launcher not installed here, skipped'); continue; }
  await actions();
  await ev(`[...(${rowSel(name)}).querySelectorAll('button')].find((b) => b.textContent.trim() === 'Ligar').click(); true`); await sleep(700);
  const box = await ev(`(${rowSel(name)}).querySelector('.paste-code')?.innerText.replace(/\\n/g, ' / ') ?? null`);
  const found = !!box && box.includes('Encontrei a sessão');
  launcherSeen[p] = found;
  ok(`${name}: Ligar shows the launcher session or how to sign in`, !!box && (found || box.includes('Não encontrei nenhuma sessão')), box?.slice(0, 160));
  ok(`${name}: no full email on screen`, !/[A-Za-z0-9._%+-]{2,}@/.test(box ?? ''), '');
  ok(`${name}: nothing linked before confirming`, !(await linkedNow()).includes(p) && (await actions()).length === 0);
  // Cancelar first: still nothing linked
  await ev(`[...(${rowSel(name)}).querySelectorAll('.paste-code button')].find((b) => b.textContent.trim() === 'Cancelar').click(); true`); await sleep(300);
  ok(`${name}: Cancelar links nothing`, !(await linkedNow()).includes(p) && !(await ev(`!!(${rowSel(name)}).querySelector('.paste-code')`)));
}
// confirm the ones that have a session
for (const [name, p] of LAUNCHERS.filter(([, p]) => launcherSeen[p])) {
  // the dialog re-renders while the previous link rescans: wait for each button before clicking
  const ligar = `[...(${rowSel(name)})?.querySelectorAll('button') ?? []].find((b) => b.textContent.trim() === 'Ligar' && !b.disabled)`;
  await wait(`!!(${ligar})`, 15000);
  await ev(`(${ligar}).click(); true`);
  const confirmBtn = `[...(${rowSel(name)})?.querySelectorAll('.paste-code button') ?? []].find((b) => b.textContent.includes('Ligar esta conta'))`;
  await wait(`!!(${confirmBtn})`, 15000);
  await ev(`(${confirmBtn}).click(); true`); await sleep(400);
}
// Linking triggers rescans; wait until the library has settled (GH_TEST_SETTLE ms, default 0.8 s)
await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000); await sleep(Number(process.env.GH_TEST_SETTLE ?? 800));
await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000);
const linkedAfter = await linkedNow();
const libAfter = JSON.parse(await ev(`window.gameCenter.getLibrary().then((l) => JSON.stringify(l.results.flatMap((r) => r.games)))`));
for (const [name, p] of LAUNCHERS.filter(([, p]) => launcherSeen[p])) {
  const n = libAfter.filter((g) => g.platform === p && g.installed).length;
  const t = (await rowText(name)) ?? '';
  ok(`${name}: "Ligar esta conta" links it`, linkedAfter.includes(p), JSON.stringify(linkedAfter));
  const rowN = Number(t.match(/(\d+) jogos? instalados?/)?.[1] ?? -1);
  ok(`${name}: row says "Ligado como …" and its games appear in the library`, t.includes('Ligado como') && rowN === n, `${t.replace(/[A-Za-z0-9]@/, '?@')} · ${n} in library`);
}
// every installed game of the linked launchers is in the library (e.g. Diablo III after Battle.net)
for (const [name, p] of LAUNCHERS.filter(([, p]) => launcherSeen[p])) {
  const titles = libAfter.filter((g) => g.platform === p && g.installed).map((g) => g.title);
  const found = Number(((await rowText(name)) ?? '').match(/(\d+) jogos? instalados?/)?.[1] ?? -1); // count shown in Contas
  ok(`${name}: its installed games are listed`, titles.length === found, `${titles.join(', ') || 'none'} (launcher has ${found})`);
}
// optional screenshot of Contas (GH_TEST_SHOT=path.png)
if (process.env.GH_TEST_SHOT) { await r.send('Page.enable'); const { writeFileSync } = await import('node:fs'); writeFileSync(process.env.GH_TEST_SHOT, Buffer.from((await r.send('Page.captureScreenshot', { format: 'png' })).data, 'base64')); }
// Desligar one of them asks and removes its games
const firstLinked = LAUNCHERS.find(([, p]) => launcherSeen[p]);
if (firstLinked) {
  const [name, p] = firstLinked;
  await ev(`(() => { window.__confirmText = null; window.confirm = (t) => { window.__confirmText = t; return true; }; [...(${rowSel(name)}).querySelectorAll('button')].find((b) => b.textContent.trim() === 'Desligar').click(); return true; })()`); await sleep(600);
  await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000); await sleep(Number(process.env.GH_TEST_SETTLE ?? 600));
  await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000);
  const libOff = JSON.parse(await ev(`window.gameCenter.getLibrary().then((l) => JSON.stringify(l.results.flatMap((r) => r.games)))`));
  ok(`${name}: Desligar asks, unlinks and hides its games`, !!(await ev(`window.__confirmText`)) && !(await linkedNow()).includes(p) && libOff.filter((g) => g.platform === p).length === 0, await ev(`window.__confirmText`));
}
// GOG and Xbox sign in in an app window ("Entrar"); GOG also offers the browser, whose help
// explains how to copy the blank page's address
ok('Xbox / Microsoft Store: "Entrar" opens the official login in an app window', await ev(`[...(${rowSel('Xbox / Microsoft Store')})?.querySelectorAll('button') ?? []].some((b) => b.textContent.trim() === 'Entrar')`), await rowText('Xbox / Microsoft Store'));
{
  const btn = `[...(${rowSel('GOG')})?.querySelectorAll('button') ?? []].find((b) => b.textContent.includes('no navegador'))`;
  if (!(await ev(`!!(${btn})`))) ok('GOG: help text', false, 'no "ou no navegador" link');
  else {
    await ev(`(${btn}).click(); true`); await sleep(500);
    a = await actions();
    const help = await ev(`(${rowSel('GOG')}).querySelector('.paste-code')?.innerText ?? ''`);
    ok('GOG: browser login recorded and help mentions Ctrl+L / Ctrl+C', a.some((x) => x.kind === 'openBrowserLogin' && x.id === 'gog') && help.includes('Ctrl+L') && help.includes('Ctrl+C'), help.slice(0, 140).replace(/\n/g, ' / '));
  }
}
ok('Contas: page text has no key-like strings', await ev(`!/[A-F0-9]{32}/.test(__t.q('.overlay').innerText)`));
// browser login (recorded: no browser opens, no code is exchanged)
const epicBtn = `__t.qa('.overlay .account').find((a) => a.querySelector('.account-name')?.textContent === 'Epic Games')?.querySelector('button.primary')`;
if (await ev(`(${epicBtn})?.textContent.includes('Entrar no navegador') ?? false`)) {
  await ev(`(${epicBtn}).click(); true`); await sleep(400);
  a = await actions();
  ok('Contas: Epic "Entrar no navegador" asks for the browser login', a.length === 1 && a[0].kind === 'openBrowserLogin' && a[0].id === 'epic', JSON.stringify(a));
  const paste = `(${rowSel('Epic Games')}).querySelector('.paste-code input')`;
  ok('Contas: paste box appears and is a password field', await ev(`(${paste})?.type === 'password'`));
  await ev(`__t.type(${paste}, 'not-a-real-code-123'); true`); await sleep(150);
  await ev(`[...(${rowSel('Epic Games')}).querySelectorAll('.paste-code button')].find((b) => b.textContent.includes('Concluir')).click(); true`); await sleep(500);
  a = await actions();
  ok('Contas: pasted code is sent once (recorder keeps only its length)', a.length === 1 && a[0].kind === 'submitCode' && a[0].id === 'epic' && a[0].length === 19, JSON.stringify(a));
  ok('Contas: paste box cleared after submit', await ev(`(${paste})?.value === ''`));
  ok('Contas: stub error shown, not connected', !!(await ev(`__t.q('.overlay .error')?.textContent ?? ''`)));
} else ok('Contas: Epic "Entrar no navegador" button', false, 'not found (account already connected in the copy?)');
await ev(`(() => { const b = __t.byText('.overlay .dialog-actions button', 'Concluído'); if (b) b.click(); else __t.q('.overlay')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); return true; })()`); await sleep(400);
ok('Contas closes', await ev(`!__t.q('.overlay')`));
await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000);

// Desligar (Epic shown as connected only inside this test copy; the disconnect is recorded)
const closeContas = async () => { await ev(`(() => { const b = __t.byText('.overlay .dialog-actions button', 'Concluído'); if (b) b.click(); return true; })()`); await sleep(500); await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000); };
await fakeAccounts({ epic: { displayName: 'Conta de teste', accountId: 'test' } });
await ev(`__t.click(__t.byText('.rail > button', 'Contas'))`); await sleep(600);
const epicOff = `__t.qa('.overlay .account').find((a) => a.querySelector('.account-name')?.textContent === 'Epic Games')?.querySelector('button.ghost')`;
ok('Contas: connected Epic shows "Desligar"', await ev(`(${epicOff})?.textContent === 'Desligar'`), await rowText('Epic Games'));
await actions();
await ev(`(() => { window.__confirmText = null; window.confirm = (t) => { window.__confirmText = t; return false; }; (${epicOff}).click(); return true; })()`); await sleep(400);
const askText = await ev(`window.__confirmText`);
a = await actions();
ok('Desligar asks for confirmation', !!askText, askText ?? 'no confirm dialog');
ok('Desligar: cancelling keeps the account', a.length === 0, JSON.stringify(a));
await ev(`(() => { window.confirm = () => true; (${epicOff}).click(); return true; })()`); await sleep(500);
a = await actions();
ok('Desligar: confirming disconnects that account only', a.length === 1 && a[0].kind === 'disconnect' && a[0].id === 'epic', JSON.stringify(a));
await fakeAccounts(null);
await closeContas();

// Steam: one button on the right, "Ligar com Web API key" (no browser); the SteamID comes from
// the Steam on this PC, and the browser sign-in is only a fallback
const steamRow = `__t.qa('.overlay .account').find((a) => a.querySelector('.account-name')?.textContent === 'Steam')`;
const steamBtn = `(${steamRow})?.querySelector(':scope > button')`;
await ev(`__t.click(__t.byText('.rail > button', 'Contas'))`); await sleep(600);
ok('Steam row: one button on the right, "Ligar com Web API key"', await ev(`(${steamRow})?.querySelectorAll(':scope > button').length === 1 && (${steamBtn}).textContent.includes('Ligar com Web API key')`), await rowText('Steam'));
ok('Steam row: no key field before signing in', await ev(`!(${steamRow}).querySelector('input')`));
await actions();
await ev(`(${steamBtn}).click(); true`); await sleep(600);
a = await actions();
ok('Steam: "Ligar com Web API key" opens no browser', a.length === 0, JSON.stringify(a));
if (!(await ev(`(${steamRow}).innerText.includes('Conta Steam:')`))) {
  // No Steam account on this PC: use the browser fallback (recorded)
  await ev(`__t.click([...(${steamRow}).querySelectorAll('.paste-code button')].find((b) => b.textContent.includes('navegador')))`); await sleep(600);
  a = await actions();
  ok('Steam: browser sign-in only as the fallback', a.length === 1 && a[0].kind === 'steamLogin', JSON.stringify(a));
}
const steamKey = `(${steamRow})?.querySelector('.paste-code input')`;
ok('Steam: key box is a password field and empty', await ev(`(${steamKey})?.type === 'password' && (${steamKey}).value === ''`));
await ev(`__t.type(${steamKey}, '00000000000000000000000000000000'); true`); await sleep(150);
await saves();
await ev(`__t.click([...(${steamRow}).querySelectorAll('.paste-code button')].find((b) => b.textContent.includes('Concluir')))`); await sleep(800);
let sv = await saves();
ok('Steam: the pasted key is saved (value never recorded)', sv.some((x) => x.steamApiKey === 'set' && x.steamId === 'set'), JSON.stringify(sv));
await closeContas();
let st2 = JSON.parse(await ev(`window.gameCenter.getSettings().then(JSON.stringify)`));
ok('Steam: settings only say a key exists (no key in settings)', st2.hasSteamApiKey === true && !st2.steamApiKey, `hasSteamApiKey=${st2.hasSteamApiKey}`);
await ev(`__t.click(__t.byText('.rail > button', 'Contas'))`); await sleep(600);
ok('Steam: connected row says "Ligado como …" with "Desligar" on the right', await ev(`(${steamRow}).innerText.includes('Ligado como') && (${steamBtn})?.textContent.trim() === 'Desligar'`), (await rowText('Steam'))?.replace(/\d{17}/, '<SteamID>'));
ok('Steam: no "Desligar Steam" text any more', await ev(`!__t.byText('.overlay button', 'Desligar Steam')`));
await ev(`(() => { window.__confirmText = null; window.confirm = (t) => { window.__confirmText = t; return false; }; (${steamBtn}).click(); return true; })()`); await sleep(400);
sv = await saves();
ok('Steam Desligar asks for confirmation; cancel keeps it', !!(await ev(`window.__confirmText`)) && sv.length === 0, await ev(`window.__confirmText`));
await ev(`(() => { window.confirm = () => true; (${steamBtn}).click(); return true; })()`); await sleep(800);
await closeContas();
sv = await saves();
ok('Steam Desligar saves an empty SteamID (the key is deleted by "forget Steam" in main)', sv.some((x) => x.steamId === 'empty'), JSON.stringify(sv));
st2 = JSON.parse(await ev(`window.gameCenter.getSettings().then(JSON.stringify)`));
ok('Steam Desligar: key and SteamID gone', !st2.hasSteamApiKey && !st2.steamId, `hasSteamApiKey=${st2.hasSteamApiKey} steamId=${st2.steamId ? 'set' : 'empty'}`);

// EA / Battle.net games found on the PC launch through their own launcher (recorded)
for (const [p, prefix] of [['ea', 'origin2://'], ['battlenet', 'battlenet://']]) {
  const g = lib.find((x) => x.platform === p && x.installed);
  if (!g) { ok(`${p}: installed game`, true, 'none installed on this PC, skipped'); continue; }
  await ev(`__t.type(__t.q('.search input'), ${JSON.stringify(g.title)})`); await sleep(400);
  await ev(`__t.click(__t.byText('.library > .grid > *', ${JSON.stringify(g.title)}))`); await sleep(300);
  await ev(`__t.click(__t.byText('.details-actions button', 'Jogar'))`); await sleep(400);
  a = await actions();
  ok(`${p}: Jogar on "${g.title}" uses ${prefix}`, a.length === 1 && String(a[0].url ?? '').startsWith(prefix), JSON.stringify(a[0] ?? null));
  await ev(`__t.key('Escape')`); await sleep(200);
  await ev(`__t.type(__t.q('.search input'), '')`); await sleep(300);
}

} // end contas
// ---------- 8. rescan ----------
const before = await ev(`window.gameCenter.getLibrary().then((l) => l.scannedAt)`);
await ev(`__t.click(__t.byText('.rail > button', 'Atualizar'))`); await sleep(300);
const spinning = await ev(`!!__t.byText('.rail > button', 'A atualizar')`);
await wait(`!__t.byText('.rail > button', 'A atualizar')`, 120000);
const after = await ev(`window.gameCenter.getLibrary().then((l) => l.scannedAt)`);
ok('Atualizar (rescan) runs and updates scannedAt', spinning && after !== before, `${before} → ${after}`);

// recent rail
const rec = await ev(`!!__t.q('.recent-item')`);
if (rec) { await ev(`__t.click(__t.q('.recent-item'))`); await sleep(300); ok('recent item opens details', await ev(`!!__t.q('.details')`)); await ev(`__t.key('Escape')`); }

ok('no renderer console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
const leftover = await actions();
ok('no unexpected actions left', leftover.length === 0, JSON.stringify(leftover));

const failed = results.filter((x) => !x.pass);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
r.close(); main.close();
process.exit(failed.length ? 1 : 0);



