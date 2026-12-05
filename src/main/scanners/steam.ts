import { t as tr } from '../../shared/i18n';
import path from 'node:path';
import { Game, ScanResult, Settings, UpdateInfo } from '../../shared/types';
import { child, parseVdf, str, VdfNode } from '../util/vdf';
import { listDir, readText, exists } from '../util/fs';
import { readRegValue } from '../util/registry';
import { artUrl, findSteamArt } from '../steamArt';

/** Tools and runtimes that Steam installs but are not games. */
const NON_GAMES = new Set(['228980', '1070560', '1391110', '1628350', '1493710', '250820', '1826330']);

const CDN = 'https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps';

export function steamCover(appId: string): string {
  return `https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/${appId}/library_600x900.jpg`;
}

export function steamGame(appId: string, title: string, installed: boolean): Game {
  return {
    id: `steam:${appId}`,
    platform: 'steam',
    platformGameId: appId,
    title,
    installed,
    coverUrl: steamCover(appId),
    coverFallbacks: [`${CDN}/${appId}/header.jpg`],
    heroUrl: `${CDN}/${appId}/library_hero.jpg`,
    launch: { kind: 'url', url: `steam://rungameid/${appId}` },
    install: { kind: 'url', url: `steam://install/${appId}` }
  };
}

export function libraryPaths(libraryFoldersVdf: string, steamRoot: string): string[] {
  const root = parseVdf(libraryFoldersVdf);
  const lf = child(root, 'libraryfolders') ?? root;
  const out = new Set<string>([path.normalize(steamRoot)]);
  for (const v of Object.values(lf)) {
    if (typeof v === 'object') {
      const p = str(v as VdfNode, 'path');
      if (p) out.add(path.normalize(p));
    } else if (/^[a-z]:\\/i.test(v)) {
      out.add(path.normalize(v)); // very old format: "1" "D:\\SteamLibrary"
    }
  }
  return [...out];
}

export function parseAppManifest(acf: string, libraryPath: string): Game | null {
  const st = child(parseVdf(acf), 'appstate');
  const appId = str(st, 'appid');
  const name = str(st, 'name');
  if (!appId || !name || NON_GAMES.has(appId)) return null;
  const flags = Number(str(st, 'stateflags') ?? '4');
  const g = steamGame(appId, name, (flags & 4) === 4);
  const dir = str(st, 'installdir');
  if (dir) g.installPath = path.join(libraryPath, 'steamapps', 'common', dir);
  const size = Number(str(st, 'sizeondisk'));
  if (size > 0) g.sizeBytes = size;
  if (g.installed) {
    g.update = steamUpdateInfo(st);
    if ((flags & 2) === 2 && str(st, 'autoupdatebehavior') !== '2') g.update.updateOnLaunch = true;
    g.updateAction = { kind: 'url', url: 'steam://nav/downloads' };
    g.verifyAction = { kind: 'url', url: `steam://validate/${appId}` };
  }
  return g;
}

/**
 * Prepares an appmanifest so Steam downloads its pending update right away:
 * AutoUpdateBehavior 2 (high priority: Steam updates immediately instead of
 * picking a date), clears the UpdatePaused bit and moves the schedule to the
 * past. Null when nothing needs changing.
 */
export function prepareAutoUpdate(acf: string, nowSec = Math.floor(Date.now() / 1000)): string | null {
  const flags = Number(acf.match(/"StateFlags"\s+"(\d+)"/i)?.[1] ?? 0);
  if (!(flags & 2)) return null; // no pending update
  let out = acf;
  const set = (key: string, f: (v: string) => string) => {
    const re = new RegExp(`("${key}"\\s+")(\\d+)(")`, 'i');
    out = out.replace(re, (_m, a: string, v: string, b: string) => `${a}${f(v)}${b}`);
  };
  set('AutoUpdateBehavior', () => '2');
  set('StateFlags', (v) => String(Number(v) & ~512));
  set('ScheduledAutoUpdate', (v) => (Number(v) > nowSec ? String(nowSec - 60) : v));
  return out === acf ? null : out;
}

// EAppState bits from the Steam client
const UPDATE_REQUIRED = 2;
const UPDATE_RUNNING = 256;
const UPDATE_PAUSED = 512;
const UPDATE_STARTED = 1024;
const DOWNLOADING = 1048576;

export function steamUpdateInfo(st: VdfNode | undefined): UpdateInfo {
  const flags = Number(str(st, 'stateflags') ?? '4');
  const build = str(st, 'buildid');
  const target = str(st, 'targetbuildid');
  const last = Number(str(st, 'lastupdated'));
  const toDownload = Number(str(st, 'bytestodownload') ?? 0);
  const downloaded = Number(str(st, 'bytesdownloaded') ?? 0);
  const pending = (flags & UPDATE_REQUIRED) !== 0 || (!!target && target !== '0' && target !== build);
  const info: UpdateInfo = {
    status: 'upToDate',
    installedVersion: build ? `build ${build}` : undefined,
    lastUpdated: last > 0 ? new Date(last * 1000).toISOString() : undefined
  };
  if (!pending) return info;
  info.latestVersion = target && target !== '0' ? `build ${target}` : undefined;
  // BytesToDownload keeps the size of the last download, so only trust it while an update is pending
  if (toDownload > 0) {
    info.remainingBytes = Math.max(0, toDownload - downloaded);
    if (downloaded > 0) info.progress = Math.min(1, downloaded / toDownload);
  }
  info.status =
    flags & (UPDATE_RUNNING | DOWNLOADING) ? 'downloading' : flags & (UPDATE_PAUSED | UPDATE_STARTED) ? 'paused' : 'available';
  return info;
}

/** Returns the SteamID64 of the most recent logged-in account, if any. */
export function mostRecentSteamId(loginUsersVdf: string): string | undefined {
  const users = child(parseVdf(loginUsersVdf), 'users');
  if (!users) return undefined;
  const ids = Object.keys(users);
  const recent = ids.find((id) => str(users[id] as VdfNode, 'mostrecent') === '1');
  if (recent) return recent;
  // Otherwise the account that signed in last
  const ts = (id: string) => Number(str(users[id] as VdfNode, 'timestamp') ?? 0);
  return [...ids].sort((a, b) => ts(b) - ts(a))[0];
}

export async function steamManifestFiles(root: string): Promise<string[]> {
  const lfText =
    (await readText(path.join(root, 'steamapps', 'libraryfolders.vdf'))) ??
    (await readText(path.join(root, 'config', 'libraryfolders.vdf'))) ??
    '';
  const out: string[] = [];
  for (const lib of libraryPaths(lfText, root)) {
    const dir = path.join(lib, 'steamapps');
    for (const f of await listDir(dir)) if (/^appmanifest_\d+\.acf$/i.test(f)) out.push(path.join(dir, f));
  }
  return out;
}

export async function findSteamRoot(): Promise<string | undefined> {
  const candidates = [
    await readRegValue('HKEY_CURRENT_USER\\Software\\Valve\\Steam', 'SteamPath'),
    await readRegValue('HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath'),
    'C:\\Program Files (x86)\\Steam'
  ];
  for (const c of candidates) if (c && (await exists(c))) return path.normalize(c);
  return undefined;
}

/** SteamID64 of the account last signed in to the Steam client on this PC. */
export async function detectSteamId(): Promise<string | undefined> {
  const root = await findSteamRoot();
  if (!root) return undefined;
  return mostRecentSteamId((await readText(path.join(root, 'config', 'loginusers.vdf'))) ?? '');
}

/** LastPlayed per app id from userdata/<account>/config/localconfig.vdf. */
export function parseLastPlayed(localConfigVdf: string): Map<string, number> {
  const root = parseVdf(localConfigVdf);
  const apps = child(child(child(child(child(root, 'userlocalconfigstore'), 'software'), 'valve'), 'steam'), 'apps');
  const out = new Map<string, number>();
  for (const [id, v] of Object.entries(apps ?? {})) {
    const t = Number(str(v as VdfNode, 'lastplayed'));
    if (t > 0) out.set(id, t);
  }
  return out;
}

async function readLastPlayed(root: string, steamId?: string): Promise<Map<string, number>> {
  const base = path.join(root, 'userdata');
  const account = steamId ? String(BigInt(steamId) - 76561197960265728n) : undefined;
  const dirs = account ? [account] : await listDir(base);
  const merged = new Map<string, number>();
  for (const d of dirs) {
    const text = await readText(path.join(base, d, 'config', 'localconfig.vdf'));
    if (!text) continue;
    for (const [id, t] of parseLastPlayed(text)) merged.set(id, Math.max(t, merged.get(id) ?? 0));
  }
  return merged;
}

interface OwnedResponse {
  response?: { games?: { appid: number; name?: string; playtime_forever?: number; rtime_last_played?: number }[] };
}

async function fetchOwned(apiKey: string, steamId: string): Promise<OwnedResponse> {
  const url =
    'https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?' +
    new URLSearchParams({
      key: apiKey,
      steamid: steamId,
      include_appinfo: '1',
      include_played_free_games: '1',
      format: 'json'
    });
  // The public Web API only reads the key from the address (a header gives 401). The address is
  // never logged or shown, and the log file masks "key=" anyway.
  const res = await fetch(url);
  if (res.status === 401 || res.status === 403)
    throw new Error('A Steam recusou a Web API key. Confirma-a em steamcommunity.com/dev/apikey e volta a colá-la em Contas.');
  if (!res.ok) throw new Error(tr('Steam Web API respondeu {status}', { status: res.status }));
  return (await res.json()) as OwnedResponse;
}

export async function scanSteam(settings: Settings): Promise<ScanResult> {
  const root = await findSteamRoot();
  if (!root) return { platform: 'steam', ok: true, notFound: true, games: [] };

  const notes: string[] = [];
  const games = new Map<string, Game>();

  const lfText =
    (await readText(path.join(root, 'steamapps', 'libraryfolders.vdf'))) ??
    (await readText(path.join(root, 'config', 'libraryfolders.vdf'))) ??
    '';
  for (const lib of libraryPaths(lfText, root)) {
    const dir = path.join(lib, 'steamapps');
    for (const f of await listDir(dir)) {
      if (!/^appmanifest_\d+\.acf$/i.test(f)) continue;
      const text = await readText(path.join(dir, f));
      const g = text ? parseAppManifest(text, lib) : null;
      if (g) games.set(g.platformGameId, g);
    }
  }

  const steamId =
    settings.steamId?.trim() ||
    mostRecentSteamId((await readText(path.join(root, 'config', 'loginusers.vdf'))) ?? '');

  if (settings.steamApiKey && steamId) {
    try {
      const owned = await fetchOwned(settings.steamApiKey.trim(), steamId);
      const list = owned.response?.games ?? [];
      if (list.length === 0)
        notes.push('A Steam não devolveu jogos. Confirma que os detalhes do jogo no teu perfil são públicos.');
      for (const o of list) {
        const id = String(o.appid);
        const existing = games.get(id);
        const last = o.rtime_last_played ? new Date(o.rtime_last_played * 1000).toISOString() : undefined;
        if (existing) {
          existing.playtimeMinutes = o.playtime_forever;
          existing.lastPlayed ??= last;
        }
        else if (!NON_GAMES.has(id)) {
          const g = steamGame(id, o.name ?? `App ${id}`, false);
          g.playtimeMinutes = o.playtime_forever;
          g.lastPlayed = last;
          games.set(id, g);
        }
      }
    } catch (e) {
      notes.push(tr('Não consegui obter a biblioteca completa: {error}', { error: tr((e as Error).message) }));
    }
  } else {
    notes.push('Mostro só os instalados. Liga a Steam em Contas para ver os jogos por instalar.');
  }

  try {
    for (const [id, t] of await readLastPlayed(root, steamId)) {
      const g = games.get(id);
      if (g) g.lastPlayed = new Date(t * 1000).toISOString();
    }
  } catch (e) {
    console.error('[steam] localconfig.vdf', e);
  }

  // Prefer the artwork the Steam client already has on disk: it also exists for
  // newer games, whose store images live under hashed paths.
  const cache = path.join(root, 'appcache', 'librarycache');
  await Promise.all(
    [...games.values()].map(async (g) => {
      const [capsule, hero] = await Promise.all([
        findSteamArt(g.platformGameId, 'capsule', cache),
        findSteamArt(g.platformGameId, 'hero', cache)
      ]);
      if (capsule) {
        g.coverFallbacks = [g.coverUrl!, ...(g.coverFallbacks ?? [])];
        g.coverUrl = artUrl(g.platformGameId, 'capsule');
      }
      if (hero) g.heroUrl = artUrl(g.platformGameId, 'hero');
    })
  );

  return { platform: 'steam', ok: true, notes, games: [...games.values()] };
}
