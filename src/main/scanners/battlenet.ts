import { Game, ScanResult } from '../../shared/types';
import { readUninstallEntries, RegKey } from '../util/registry';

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

export async function scanBattlenet(): Promise<ScanResult> {
  const entries = await readUninstallEntries();
  const hasLauncher = entries.some((k) => /^Battle\.net$/i.test(k.values['displayname'] ?? ''));
  const games = battlenetGames(entries);
  if (!hasLauncher && games.length === 0) return { platform: 'battlenet', ok: true, notFound: true, games: [] };
  return {
    platform: 'battlenet',
    ok: true,
    notes: ['A Battle.net não expõe a biblioteca completa localmente, por isso só mostro os instalados.'],
    games
  };
}
