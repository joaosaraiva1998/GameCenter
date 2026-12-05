import path from 'node:path';
import { Action, Game, ScanResult } from '../../shared/types';
import { env, exists, listDir, readText } from '../util/fs';

interface EpicManifest {
  DisplayName?: string;
  AppName?: string;
  MainGameAppName?: string;
  InstallLocation?: string;
  LaunchExecutable?: string;
  CatalogNamespace?: string;
  CatalogItemId?: string;
  InstallSize?: number;
  AppVersionString?: string;
  PendingManifestPath?: string;
  bIsIncompleteInstall?: boolean;
}

export interface CatalogItem {
  id: string;
  namespace: string;
  title: string;
  categories?: { path: string }[];
  mainGameItem?: unknown;
  keyImages?: { type: string; url: string }[];
  releaseInfo?: { appId?: string; platform?: string[] }[];
}

function epicUrl(ns: string, item: string, app: string, action: 'launch' | 'install'): string {
  return `com.epicgames.launcher://apps/${ns}%3A${item}%3A${app}?action=${action}&silent=true`;
}

/**
 * Epic's covers come at 1200×1600 but show at about 180 px wide: ask its CDN for a 360×480
 * copy (as the Epic store does), so they load faster and take far less memory.
 */
export function smallEpicCover(url: string | undefined): string | undefined {
  if (!url || !/^https:\/\/cdn\d*\.epicgames\.com\//.test(url) || url.includes('?')) return url;
  return `${url}?h=480&quality=medium&resize=1&w=360`;
}

function cover(images: CatalogItem['keyImages']): string | undefined {
  if (!images) return undefined;
  const pref = ['DieselGameBoxTall', 'OfferImageTall', 'DieselGameBox', 'Thumbnail'];
  for (const t of pref) {
    const img = images.find((i) => i.type === t);
    if (img) return smallEpicCover(img.url);
  }
  return smallEpicCover(images[0]?.url);
}

export function parseEpicManifest(json: string): Game | null {
  let m: EpicManifest;
  try {
    m = JSON.parse(json);
  } catch {
    return null;
  }
  if (!m.AppName || !m.DisplayName) return null;
  if (m.MainGameAppName && m.MainGameAppName !== m.AppName) return null; // DLC
  if (m.AppName.startsWith('UE_')) return null; // Unreal Engine installs
  const ns = m.CatalogNamespace ?? '';
  const item = m.CatalogItemId ?? '';
  return {
    id: `epic:${m.AppName}`,
    platform: 'epic',
    platformGameId: m.AppName,
    title: m.DisplayName,
    installed: !m.bIsIncompleteInstall,
    installPath: m.InstallLocation,
    sizeBytes: m.InstallSize,
    update: { status: 'unknown', installedVersion: m.AppVersionString },
    // The Epic launcher applies pending updates when the game is opened from it
    updateAction: { kind: 'url', url: epicUrl(ns, item, m.AppName, 'launch') },
    launch: { kind: 'url', url: epicUrl(ns, item, m.AppName, 'launch') },
    launchFallback:
      m.InstallLocation && m.LaunchExecutable
        ? { kind: 'exe', path: path.join(m.InstallLocation, m.LaunchExecutable), cwd: m.InstallLocation }
        : undefined,
    install: { kind: 'url', url: epicUrl(ns, item, m.AppName, 'install') }
  };
}

const NOT_GAME_EXE = /(launcher|crash|report|setup|unins|redist|helper|updater|anticheat|eac|vc_|dxsetup|uploader)/i;
/** Folders where games usually keep their real exe, relative to the install folder. */
export const GAME_EXE_DIRS = ['bin/x64', 'bin/win64', 'Binaries/Win64', 'x64', ''];

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Picks the game's own exe when the manifest only names a pre-launcher (which
 * typically quits straight away without the Epic launcher behind it).
 */
export function pickGameExe(title: string, folders: { dir: string; files: string[] }[]): string | undefined {
  const want = squash(title);
  for (const { dir, files } of folders) {
    const exes = files.filter((f) => f.toLowerCase().endsWith('.exe') && !NOT_GAME_EXE.test(f));
    const named = exes.find((f) => {
      const n = squash(f.replace(/\.exe$/i, '').replace(/-(win64-)?shipping$/i, ''));
      return n.length > 2 && (want.startsWith(n) || n.startsWith(want));
    });
    if (named) return path.join(dir, named);
    if (exes.length === 1 && dir) return path.join(dir, exes[0]);
  }
  return undefined;
}

/** Decodes the launcher's catalog cache (base64-encoded JSON array). */
export function parseCatCache(raw: string): Game[] {
  let items: CatalogItem[];
  try {
    items = JSON.parse(Buffer.from(raw.trim(), 'base64').toString('utf8'));
  } catch {
    return [];
  }
  if (!Array.isArray(items)) return [];
  return items.map(epicGameFromCatalog).filter((g): g is Game => g !== null);
}

/** A base game from a catalog item; null for DLC, add-ons and non-games. */
const EXTRAS = /\b(bonus content|soundtrack|ost|artbook|art book|wallpapers?|dlc|season pass|expansion pass|upgrade)\b/i;

export function epicGameFromCatalog(it: CatalogItem): Game | null {
  if (it.mainGameItem) return null; // DLC / add-on
  if (EXTRAS.test(it.title)) return null; // extras that Epic files as games
  const cats = (it.categories ?? []).map((c) => c.path);
  if (cats.length && (!cats.includes('games') || cats.includes('addons') || cats.includes('digitalextras'))) return null;
  const appId = it.releaseInfo?.find((r) => r.appId && (!r.platform || r.platform.includes('Windows')))?.appId;
  if (!appId) return null;
  return {
    id: `epic:${appId}`,
    platform: 'epic',
    platformGameId: appId,
    title: it.title,
    installed: false,
    coverUrl: cover(it.keyImages),
    heroUrl: it.keyImages?.find((i) => i.type === 'DieselGameBox' || i.type === 'OfferImageWide')?.url,
    launch: { kind: 'url', url: epicUrl(it.namespace, it.id, appId, 'launch') },
    install: { kind: 'url', url: epicUrl(it.namespace, it.id, appId, 'install') }
  };
}

/** Replaces a pre-launcher fallback (or none) with the game's real exe when one is found. */
async function resolveGameExe(g: Game): Promise<void> {
  const fb = g.launchFallback;
  if (!g.installPath || (fb?.kind === 'exe' && !/launcher/i.test(path.basename(fb.path)))) return;
  const folders = await Promise.all(
    GAME_EXE_DIRS.map(async (d) => ({ dir: path.join(g.installPath!, d), files: await listDir(path.join(g.installPath!, d)) }))
  );
  const exe = pickGameExe(g.title, folders);
  if (exe) g.launchFallback = { kind: 'exe', path: exe, cwd: path.dirname(exe) };
}

export interface LauncherInstalled {
  AppName: string;
  InstallLocation: string;
  NamespaceId?: string;
  ItemId?: string;
  /** Installed build, compared with the latest one when the Epic account is connected */
  AppVersion?: string;
}

/** "Cyberpunk2077" → "Cyberpunk 2077", "AlanWake2" → "Alan Wake 2" */
export function titleFromFolder(dir: string): string {
  return (dir.split(/[\\/]+/).filter(Boolean).pop() ?? dir)
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Za-z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * A folder can hold the base game and its add-ons (Cyberpunk: Ginger, EP1 and
 * RedMod all point at the same folder). Keep one entry per folder: the one the
 * catalog knows as a game, else one with a codename, else the first.
 */
export function pickBaseInstalls(list: LauncherInstalled[], isGame: (appName: string) => boolean): LauncherInstalled[] {
  const byDir = new Map<string, LauncherInstalled[]>();
  for (const e of list) {
    const k = e.InstallLocation.toLowerCase().replace(/[\\/]+$/, '');
    byDir.set(k, [...(byDir.get(k) ?? []), e]);
  }
  // Add-ons usually have hex ids as AppName; base games a codename ("Ginger").
  return [...byDir.values()].map(
    (g) => g.find((e) => isGame(e.AppName)) ?? g.find((e) => !/^[0-9a-f]{8,}$/i.test(e.AppName)) ?? g[0]
  );
}

/** Minimal game for an install that is in LauncherInstalled.dat but not in the catalog cache. */
export function epicGameFromInstalled(e: LauncherInstalled): Game {
  const ns = e.NamespaceId ?? '';
  const item = e.ItemId ?? '';
  const launch: Action = { kind: 'url', url: epicUrl(ns, item, e.AppName, 'launch') };
  return {
    id: `epic:${e.AppName}`,
    platform: 'epic',
    platformGameId: e.AppName,
    title: titleFromFolder(e.InstallLocation),
    titleGuessed: true,
    installed: true,
    installPath: e.InstallLocation,
    update: { status: 'unknown', installedVersion: e.AppVersion },
    updateAction: launch,
    launch,
    install: { kind: 'url', url: epicUrl(ns, item, e.AppName, 'install') }
  };
}

/**
 * LauncherInstalled.dat lists the installs even when the per-game manifests
 * are missing (e.g. after a launcher repair wipes the Manifests folder).
 */
export function parseLauncherInstalled(json: string): LauncherInstalled[] {
  try {
    const list = (JSON.parse(json) as { InstallationList?: Partial<LauncherInstalled>[] }).InstallationList ?? [];
    return list.filter((e): e is LauncherInstalled => !!e.AppName && !!e.InstallLocation && !e.AppName.startsWith('UE_'));
  } catch {
    return [];
  }
}

export async function scanEpic(): Promise<ScanResult> {
  const programData = env('ProgramData', 'C:\\ProgramData');
  const manifestsDir = path.join(programData, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  const catCache = path.join(
    env('LOCALAPPDATA', ''),
    'EpicGamesLauncher',
    'Saved',
    'Data',
    'Catalog',
    'catcache.bin'
  );
  if (
    !(await exists(manifestsDir)) &&
    !(await exists(catCache)) &&
    !(await exists(path.join(programData, 'Epic', 'UnrealEngineLauncher', 'LauncherInstalled.dat')))
  )
    return { platform: 'epic', ok: true, notFound: true, games: [] };

  const games = new Map<string, Game>();
  // Newer launchers keep the catalog cache in ProgramData instead of LocalAppData
  const catText = (await readText(catCache)) ?? (await readText(path.join(programData, 'Epic', 'EpicGamesLauncher', 'Data', 'Catalog', 'catcache.bin')));
  if (catText) for (const g of parseCatCache(catText)) games.set(g.platformGameId, g);

  for (const f of await listDir(manifestsDir)) {
    if (!f.toLowerCase().endsWith('.item')) continue;
    const text = await readText(path.join(manifestsDir, f));
    const g = text ? parseEpicManifest(text) : null;
    if (!g) continue;
    // A downloaded-but-not-applied update leaves its manifest in .egstore\Pending
    const pending = (JSON.parse(text!) as EpicManifest).PendingManifestPath;
    if (g.update && (await exists(pending))) g.update.status = 'available';
    await resolveGameExe(g);
    const cached = games.get(g.platformGameId);
    games.set(g.platformGameId, { ...g, coverUrl: smallEpicCover(cached?.coverUrl ?? g.coverUrl) });
  }

  // Installs without a manifest: trust LauncherInstalled.dat if the folder still exists.
  const installedDat = await readText(path.join(programData, 'Epic', 'UnrealEngineLauncher', 'LauncherInstalled.dat'));
  for (const e of pickBaseInstalls(parseLauncherInstalled(installedDat ?? ''), (a) => games.has(a))) {
    const g = games.get(e.AppName);
    if (g?.installed || !(await exists(e.InstallLocation))) continue;
    const fixed: Game = g
      ? { ...g, installed: true, installPath: e.InstallLocation, update: { status: 'unknown', installedVersion: e.AppVersion }, updateAction: g.launch }
      : epicGameFromInstalled(e);
    await resolveGameExe(fixed);
    games.set(e.AppName, fixed);
  }

  const notInstalled = [...games.values()].filter((g) => !g.installed).length;
  const notes = notInstalled
    ? ['Os jogos por instalar vêm da cache do launcher da Epic. Abre o launcher para a atualizar.']
    : ['Mostro só os instalados. Entra com a conta Epic em Contas (“Entrar no navegador”) para veres a biblioteca toda.'];
  return { platform: 'epic', ok: true, notes, games: [...games.values()] };
}
