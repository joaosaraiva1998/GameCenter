import { app } from 'electron';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { LibrarySnapshot, PlatformId, ScanResult, Settings } from '../shared/types';
import { resetRegistryCache } from './util/registry';
import { scanSteam } from './scanners/steam';
import { scanEpic } from './scanners/epic';
import { scanGog } from './scanners/gog';
import { scanXbox } from './scanners/xbox';
import { scanEa } from './scanners/ea';
import { scanUbisoft } from './scanners/ubisoft';
import { scanBattlenet } from './scanners/battlenet';
import { scanManual } from './scanners/manual';
import { withOnlineLibrary } from './accounts';

const DEFAULT_SETTINGS: Settings = { manualGames: [], favorites: [], hidden: [], disabledPlatforms: [] };

const scanners: Record<PlatformId, (s: Settings) => Promise<ScanResult>> = {
  steam: scanSteam,
  epic: () => scanEpic(),
  gog: () => scanGog(),
  xbox: () => scanXbox(),
  ea: () => scanEa(),
  ubisoft: () => scanUbisoft(),
  battlenet: () => scanBattlenet(),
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

export const getSettings = () => readJson<Settings>('settings.json', DEFAULT_SETTINGS);

export async function saveSettings(s: Settings): Promise<Settings> {
  const merged = { ...DEFAULT_SETTINGS, ...s };
  await writeJson('settings.json', merged);
  return merged;
}

export const getCachedLibrary = () =>
  readJson<LibrarySnapshot>('library.json', { scannedAt: null, results: [] });

let scanning: Promise<LibrarySnapshot> | null = null;

export function scanAll(): Promise<LibrarySnapshot> {
  scanning ??= (async () => {
    resetRegistryCache();
    const settings = await getSettings();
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
    const snap: LibrarySnapshot = { scannedAt: new Date().toISOString(), results };
    await writeJson('library.json', snap);
    return snap;
  })().finally(() => {
    scanning = null;
  });
  return scanning;
}
