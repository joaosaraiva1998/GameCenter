import path from 'node:path';
import { Game, ScanResult } from '../../shared/types';
import { readUninstallEntries, RegKey } from '../util/registry';
import { exists } from '../util/fs';

/** Games that come with their own launcher and no store (found in "Programs and Features"). */
const KNOWN: { match: RegExp; title: string; exe?: string; genres?: string[] }[] = [
  // Not on Steam, so the store can't give its genres
  { match: /^Hytale\b/i, title: 'Hytale', genres: ['Ação', 'Aventura', 'RPG', 'Sandbox', 'Sobrevivência'] }
];

/** Exe from a DisplayIcon value such as `"C:\Hytale\Hytale Launcher.exe",0`. */
export function exeFromIcon(icon?: string): string | undefined {
  const m = icon?.replace(/^"/, '').match(/^(.+?\.exe)/i);
  return m?.[1];
}

export function otherGameFromEntry(k: RegKey): Game | null {
  const name = k.values['displayname'] ?? '';
  const known = KNOWN.find((x) => x.match.test(name));
  if (!known) return null;
  const dir = k.values['installlocation']?.replace(/"/g, '');
  const exe = exeFromIcon(k.values['displayicon']) ?? (dir && known.exe ? path.join(dir, known.exe) : undefined);
  const id = known.title.toLowerCase().replace(/\W+/g, '-');
  return {
    id: `other:${id}`,
    platform: 'other',
    platformGameId: id,
    title: known.title,
    installed: true,
    genres: known.genres,
    installPath: dir || (exe ? path.dirname(exe) : undefined),
    launch: exe ? { kind: 'exe', path: exe } : dir ? { kind: 'folder', path: dir } : undefined
  };
}

export async function scanOther(): Promise<ScanResult> {
  const games: Game[] = [];
  for (const k of await readUninstallEntries()) {
    const g = otherGameFromEntry(k);
    if (!g || games.some((x) => x.id === g.id)) continue;
    if (g.installPath && !(await exists(g.installPath))) continue;
    games.push(g);
  }
  return games.length ? { platform: 'other', ok: true, games } : { platform: 'other', ok: true, notFound: true, games: [] };
}
