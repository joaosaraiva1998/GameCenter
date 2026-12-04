import { Game, ScanResult } from '../../shared/types';
import path from 'node:path';
import { readUninstallEntries, RegKey } from '../util/registry';
import { readText } from '../util/fs';

/** Battle.net product codes, used by `battlenet://<code>`. */
const PRODUCT_CODES: [RegExp, string][] = [
  [/^World of Warcraft Classic/i, 'WoWC'],
  [/^World of Warcraft/i, 'WoW'],
  [/^Diablo IV/i, 'Fen'],
  [/^Diablo III/i, 'D3'],
  [/^Diablo II: Resurrected/i, 'OSI'],
  [/^Diablo Immortal/i, 'ANBS'],
  [/^Overwatch/i, 'Pro'],
  [/^Hearthstone/i, 'WTCG'],
  [/^Heroes of the Storm/i, 'Hero'],
  [/^StarCraft II/i, 'S2'],
  [/^StarCraft/i, 'S1'],
  [/^Warcraft III/i, 'W3'],
  [/^Warcraft Rumble/i, 'GRY'],
  [/^Call of Duty: Black Ops Cold War/i, 'ZEUS'],
  [/^Call of Duty: Modern Warfare II/i, 'AUKS'],
  [/^Call of Duty: Black Ops 4/i, 'VIPR'],
  [/^Call of Duty: Modern Warfare/i, 'ODIN'],
  [/^Call of Duty/i, 'AUKS'],
  [/^Crash Bandicoot/i, 'WLBY'],
  [/^Tony Hawk/i, 'LAZR']
];

export function battlenetCode(name: string): string | undefined {
  return PRODUCT_CODES.find(([re]) => re.test(name))?.[1];
}

export function isBlizzardGame(k: RegKey): boolean {
  const pub = k.values['publisher'] ?? '';
  const name = k.values['displayname'] ?? '';
  return /Blizzard Entertainment|Activision/i.test(pub) && !!name && !/^Battle\.net/i.test(name) &&
    /Battle\.net/i.test(k.values['uninstallstring'] ?? '');
}

export function battlenetGames(entries: RegKey[]): Game[] {
  return entries.filter(isBlizzardGame).map((k) => {
    const name = k.values['displayname'];
    const code = battlenetCode(name);
    const dir = k.values['installlocation'];
    return {
      id: `battlenet:${code ?? k.name}`,
      platform: 'battlenet',
      platformGameId: code ?? k.name,
      title: name,
      installed: true,
      installPath: dir,
      launch: code ? { kind: 'url', url: `battlenet://${code}` } : dir ? { kind: 'folder', path: dir } : undefined
    } satisfies Game;
  });
}

/** battlenet:// codes → product names of Blizzard's version service (mostly the same in lower case). */
const TACT: Record<string, string> = { Fen: 'fenris', VIPR: 'viper', WoWC: 'wow_classic' };
export const tactProduct = (code: string) => TACT[code] ?? code.toLowerCase();

/** Blizzard's pipe tables (.build.info, version service): "Name!TYPE:n|…" header, then rows. */
export function parsePipeTable(text: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
  if (!lines.length) return [];
  const cols = lines[0].split('|').map((c) => c.split('!')[0].trim().toLowerCase());
  return lines.slice(1).map((l) => Object.fromEntries(l.split('|').map((v, i) => [cols[i], v.trim()])));
}

/** Installed version, region and product (TACT code, e.g. "d3") from the game's .build.info. */
export function installedBuild(buildInfo: string, code?: string): { version: string; region: string; product: string } | undefined {
  const rows = parsePipeTable(buildInfo);
  const r = rows.find((x) => x['active'] === '1') ?? rows[0];
  // Some games leave Product empty: fall back to the code from the scanner
  const product = r?.['product'] || (code ? tactProduct(code) : '');
  if (!r?.['version'] || !product) return undefined;
  return { version: r['version'], region: r['branch'] || 'eu', product };
}

/** Latest version for a region from Blizzard's public version service. */
export function latestFromVersions(text: string, region: string): string | undefined {
  const rows = parsePipeTable(text);
  return (rows.find((r) => r['region'] === region) ?? rows.find((r) => r['region'] === 'us'))?.['versionsname'];
}

async function addUpdateInfo(g: Game): Promise<void> {
  if (!g.installPath) return;
  const info = await readText(path.join(g.installPath, '.build.info'));
  const b = info ? installedBuild(info, g.platformGameId) : undefined;
  if (!b) return;
  g.update = { status: 'unknown', installedVersion: b.version };
  if (g.launch) g.updateAction = g.launch;
  try {
    const res = await fetch(`https://us.version.battle.net/v2/products/${encodeURIComponent(b.product)}/versions`);
    const latest = res.ok ? latestFromVersions(await res.text(), b.region) : undefined;
    if (latest) g.update = { ...g.update, latestVersion: latest, status: latest === b.version ? 'upToDate' : 'available' };
  } catch {
    /* offline: keep the installed version only */
  }
}

export async function scanBattlenet(): Promise<ScanResult> {
  const entries = await readUninstallEntries();
  const hasLauncher = entries.some((k) => /^Battle\.net$/i.test(k.values['displayname'] ?? ''));
  const games = battlenetGames(entries);
  await Promise.all(games.map(addUpdateInfo));
  if (!hasLauncher && games.length === 0) return { platform: 'battlenet', ok: true, notFound: true, games: [] };
  return {
    platform: 'battlenet',
    ok: true,
    notes: ['A Battle.net não expõe a biblioteca completa localmente, por isso só mostro os instalados.'],
    games
  };
}
