import { app } from 'electron';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { LibrarySnapshot, LOCAL_PLATFORMS, PlatformId, ScanResult, Settings } from '../shared/types';
import { resetRegistryCache } from './util/registry';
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
import { applyMeta, lookup, MetaCache, needsLookup } from './metadata';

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
  return { ...rest, hasSteamApiKey: !!(await getSteamApiKey()) };
}

export const getCachedLibrary = () =>
  readJson<LibrarySnapshot>('library.json', { scannedAt: null, results: [] });

let scanning: Promise<LibrarySnapshot> | null = null;
let queued: Promise<LibrarySnapshot> | null = null;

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
    if (await getToken('xbox')) linked.add('xbox'); // signed in to the Xbox account in Contas
    for (const [i, r] of results.entries()) {
      if (!LOCAL_PLATFORMS.includes(r.platform) || linked.has(r.platform) || !r.ok || r.notFound) continue;
      results[i] = { ...r, games: [], notes: [], unlinked: { installedCount: r.games.filter((g) => g.installed).length } };
    }
    const meta = await readJson<MetaCache>('metadata.json', {});
    for (const r of results) for (const g of r.games) applyMeta(g, meta[g.id]);
    const snap: LibrarySnapshot = { scannedAt: new Date().toISOString(), results };
    await writeJson('library.json', snap);
    void enrich(snap, meta);
    return snap;
  })().finally(() => {
    scanning = null;
  });
  return scanning;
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
async function enrich(snap: LibrarySnapshot, meta: MetaCache): Promise<void> {
  if (enriching) return;
  enriching = true;
  try {
    const todo = snap.results.flatMap((r) => r.games).filter((g) => needsLookup(g, meta[g.id]));
    // installed games first: they're the ones on screen
    todo.sort((a, b) => Number(b.installed) - Number(a.installed));
    let changed = 0;
    for (const g of todo) {
      meta[g.id] = await lookup(g);
      applyMeta(g, meta[g.id]);
      changed++;
      if (changed % 10 === 0 || changed === todo.length) {
        await writeJson('metadata.json', meta);
        await writeJson('library.json', snap);
        listeners.forEach((l) => l(snap));
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
  } catch (e) {
    console.error('[metadata]', e);
  } finally {
    enriching = false;
  }
}
