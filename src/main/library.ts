import { app } from 'electron';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { LibrarySnapshot, LOCAL_PLATFORMS, PlatformId, ScanResult, Settings } from '../shared/types';
import { readUninstallEntries, resetRegistryCache } from './util/registry';
import { addUninstallActions, addVerifyActions } from './uninstall';
import { scanSteam } from './scanners/steam';
import { scanEpic } from './scanners/epic';
import { scanGog } from './scanners/gog';
import { scanXbox } from './scanners/xbox';
import { scanEa } from './scanners/ea';
import { scanUbisoft } from './scanners/ubisoft';
import { scanBattlenet } from './scanners/battlenet';
import { scanManual } from './scanners/manual';
import { scanOther } from './scanners/other';
import { withOnlineLibrary } from './accounts';
import { getSteamApiKey, getToken, setSteamApiKey } from './accounts/store';
import { dirSize } from './util/dirSize';
import { detectLanguage } from './language';
import { setLang } from '../shared/i18n';
import { applyMeta, lookup, MetaCache, needsLookup, normalizeTitle } from './metadata';

const DEFAULT_SETTINGS: Settings = { manualGames: [], favorites: [], hidden: [], disabledPlatforms: [] };

const scanners: Record<PlatformId, (s: Settings) => Promise<ScanResult>> = {
  steam: scanSteam,
  epic: () => scanEpic(),
  gog: () => scanGog(),
  xbox: () => scanXbox(),
  ea: () => scanEa(),
  ubisoft: () => scanUbisoft(),
  battlenet: () => scanBattlenet(),
  other: () => scanOther(),
  manual: scanManual
};

const file = (name: string) => path.join(app.getPath('userData'), name);

async function readJson<T>(name: string, fallback: T): Promise<T> {
  try {
    return { ...fallback, ...JSON.parse(await fs.readFile(file(name), 'utf8')) };
  } catch {
    return fallback;
  }
}

async function writeJson(name: string, data: unknown): Promise<void> {
  await fs.mkdir(path.dirname(file(name)), { recursive: true });
  const tmp = file(name + '.tmp');
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, file(name));
}

/** Settings as stored, without secrets (older versions kept the Steam key here: move it out). */
export async function getSettings(): Promise<Settings> {
  const s = await readJson<Settings>('settings.json', DEFAULT_SETTINGS);
  if (!s.language) {
    // Someone who already used the app (all in Portuguese) keeps Portuguese unless the installer says otherwise
    const existing = await fs.access(file('settings.json')).then(() => true, () => false);
    s.language = await detectLanguage(existing ? 'pt' : undefined);
    await writeJson('settings.json', s);
  }
  setLang(s.language); // texts made here (notes, errors, tray) follow it
  if (s.steamApiKey !== undefined) {
    if (s.steamApiKey.trim()) await setSteamApiKey(s.steamApiKey.trim());
    delete s.steamApiKey;
    await writeJson('settings.json', s);
  }
  return { ...s, hasSteamApiKey: !!(await getSteamApiKey()) };
}

export async function saveSettings(s: Settings): Promise<Settings> {
  const { steamApiKey, hasSteamApiKey: _ignored, ...rest } = { ...DEFAULT_SETTINGS, ...s };
  if (steamApiKey !== undefined) await setSteamApiKey(steamApiKey.trim() || undefined);
  await writeJson('settings.json', rest);
  setLang(rest.language);
  return { ...rest, hasSteamApiKey: !!(await getSteamApiKey()) };
}

export const getCachedLibrary = () =>
  readJson<LibrarySnapshot>('library.json', { scannedAt: null, results: [] });

/**
 * The Xbox account only tells which games were PLAYED (Game Pass, free-to-play, trials included),
 * not which are owned. Those not installed are shown only if the user asks, and never when the
 * same game is already in the library from another platform.
 */
export function tidyXbox(results: ScanResult[], showPlayed: boolean): void {
  const others = new Set(
    results.filter((r) => r.platform !== 'xbox').flatMap((r) => r.games.map((g) => normalizeTitle(g.title)))
  );
  for (const r of results) {
    if (r.platform !== 'xbox') continue;
    r.games = r.games.filter((g) => g.installed || (showPlayed && !others.has(normalizeTitle(g.title))));
  }
}

/** The metadata cache the enrich loop is working on (so forgetting a platform reaches it too) */
let liveMeta: MetaCache | null = null;

/**
 * Removes everything the app keeps about a platform when the user unlinks it: cached games,
 * covers/genres, favourites and hidden entries, and its settings. Secrets are removed by the
 * account's own logout. Returns the new settings.
 */
export async function forgetPlatform(id: PlatformId): Promise<Settings> {
  const prefix = `${id}:`;
  const s = await getSettings();
  const next: Settings = {
    ...s,
    favorites: s.favorites.filter((g) => !g.startsWith(prefix)),
    hidden: s.hidden.filter((g) => !g.startsWith(prefix)),
    linkedPlatforms: (s.linkedPlatforms ?? []).filter((p) => p !== id)
  };
  if (id === 'steam') {
    await setSteamApiKey(undefined);
    next.steamId = '';
  }
  if (id === 'xbox') next.showXboxPlayed = false;
  const saved = await saveSettings({ ...next, steamApiKey: undefined });

  const meta = liveMeta ?? (await readJson<MetaCache>('metadata.json', {}));
  for (const k of Object.keys(meta)) if (k.startsWith(prefix)) delete meta[k];
  await writeJson('metadata.json', meta);

  const lib = latest ?? (await getCachedLibrary());
  for (const r of lib.results) if (r.platform === id) Object.assign(r, { games: [], notes: [] });
  await writeJson('library.json', lib);
  return saved;
}

let scanning: Promise<LibrarySnapshot> | null = null;
let queued: Promise<LibrarySnapshot> | null = null;
/** The snapshot of the latest scan: metadata from an older scan must not overwrite it */
let latest: LibrarySnapshot | null = null;

/** Scans every platform. A call during a scan runs one more scan after it, so new settings are never missed. */
export function scanAll(): Promise<LibrarySnapshot> {
  if (scanning) {
    queued ??= scanning.catch(() => undefined).then(() => {
      queued = null;
      return scanAll();
    });
    return queued;
  }
  scanning = (async () => {
    resetRegistryCache();
    // The scanners get the key in memory only
    const settings = { ...(await getSettings()), steamApiKey: await getSteamApiKey() };
    const ids = (Object.keys(scanners) as PlatformId[]).filter((p) => !settings.disabledPlatforms.includes(p));
    const results = await Promise.all(
      ids.map(async (p): Promise<ScanResult> => {
        try {
          return await withOnlineLibrary(await scanners[p](settings));
        } catch (e) {
          return { platform: p, ok: false, error: (e as Error).message, games: [] };
        }
      })
    );
    // Local-only platforms show their games only after the user links them
    const linked = new Set(settings.linkedPlatforms ?? []);
    // Signed in to the account in Contas
    for (const id of ['xbox', 'epic', 'gog', 'ea', 'ubisoft', 'battlenet'] as const) if (await getToken(id)) linked.add(id);
    for (const [i, r] of results.entries()) {
      if (!LOCAL_PLATFORMS.includes(r.platform) || linked.has(r.platform) || !r.ok || r.notFound) continue;
      results[i] = { ...r, games: [], notes: [], unlinked: { installedCount: r.games.filter((g) => g.installed).length } };
    }
    tidyXbox(results, !!settings.showXboxPlayed);
    addVerifyActions(results);
    addUninstallActions(results, process.platform === 'win32' ? await readUninstallEntries().catch(() => []) : []);
    // One cache shared with a running enrich loop, so neither overwrites the other's changes
    const meta = liveMeta ?? (await readJson<MetaCache>('metadata.json', {}));
    liveMeta = meta;
    for (const r of results) for (const g of r.games) applyMeta(g, meta[g.id]);
    const snap: LibrarySnapshot = { scannedAt: new Date().toISOString(), results };
    latest = snap;
    await writeJson('library.json', snap);
    void enrich(snap, meta);
    void fillSizes();
    return snap;
  })().finally(() => {
    scanning = null;
  });
  return scanning;
}

let sizing = false;

/** Measures the install folder of games whose launcher doesn't record their size (e.g. Epic after a repair). */
async function fillSizes(): Promise<void> {
  if (sizing) return;
  sizing = true;
  let measured = 0;
  const publish = async () => {
    const now = latest;
    if (!now) return;
    await writeJson('library.json', now);
    listeners.forEach((l) => l(now));
  };
  try {
    const done = new Set<string>();
    for (;;) {
      const g = latest?.results
        .flatMap((r) => r.games)
        .find((x) => x.installed && x.installPath && x.sizeBytes === undefined && x.platform !== 'xbox' && !done.has(x.id));
      if (!g) break;
      done.add(g.id);
      const bytes = await dirSize(g.installPath!);
      if (!bytes || !latest) continue;
      for (const r of latest.results) for (const x of r.games) if (x.id === g.id) x.sizeBytes = bytes;
      measured++;
      // Save and refresh the window every few games, not after each one
      if (measured % 5 === 0) await publish();
    }
    if (measured % 5) await publish();
  } catch (e) {
    console.error('[tamanho]', e);
  } finally {
    sizing = false;
  }
}

type Listener = (s: LibrarySnapshot) => void;
const listeners: Listener[] = [];
export function onLibraryUpdated(l: Listener): void {
  listeners.push(l);
}

let enriching = false;

/**
 * Looks up genres and artwork for games not in the metadata cache, one request
 * at a time to stay inside the Steam store's rate limit, and pushes updates.
 */
async function enrich(_snap: LibrarySnapshot, meta: MetaCache): Promise<void> {
  if (enriching) return; // the running loop picks up games from newer scans too
  enriching = true;
  try {
    let changed = 0;
    const tried = new Set<string>(); // once per game per run, even if the lookup keeps failing
    for (;;) {
      // Always work on (and save) the latest scan, never an older snapshot
      const snap = latest;
      if (!snap) break;
      const games = snap.results.flatMap((r) => r.games);
      const todo = games.filter((g) => !tried.has(g.id) && needsLookup(g, meta[g.id]));
      if (!todo.length) break;
      // installed games first: they're the ones on screen
      const g = todo.sort((a, b) => Number(b.installed) - Number(a.installed))[0];
      tried.add(g.id);
      const found = await lookup(g);
      const now = latest ?? snap;
      // The platform may have been unlinked (and its data deleted) while this lookup ran
      if (!now.results.some((r) => r.games.some((x) => x.id === g.id))) continue;
      meta[g.id] = found;
      for (const r of now.results) for (const x of r.games) if (x.id === g.id) applyMeta(x, meta[g.id]);
      changed++;
      const last = !now.results.some((r) => r.games.some((x) => !tried.has(x.id) && needsLookup(x, meta[x.id])));
      if (changed % 10 === 0 || last) {
        await writeJson('metadata.json', meta);
        await writeJson('library.json', now);
        listeners.forEach((l) => l(now));
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
  } catch (e) {
    console.error('[metadata]', e);
  } finally {
    enriching = false;
  }
}
