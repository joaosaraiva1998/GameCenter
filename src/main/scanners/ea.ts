import path from 'node:path';
import { Game, ScanResult } from '../../shared/types';
import { readUninstallEntries, RegKey } from '../util/registry';
import { exists, readText } from '../util/fs';

const NOT_GAMES = /^(EA app|EA Desktop|Origin|EA Anticheat|EA Install)/i;

export function contentIds(installerXml: string): string[] {
  return [...installerXml.matchAll(/<contentID>\s*([^<\s]+)\s*<\/contentID>/gi)].map((m) => m[1]);
}

export function isEaGame(k: RegKey): boolean {
  const pub = k.values['publisher'] ?? '';
  const name = k.values['displayname'] ?? '';
  return /Electronic Arts/i.test(pub) && !!k.values['installlocation'] && !!name && !NOT_GAMES.test(name);
}

export async function scanEa(): Promise<ScanResult> {
  const entries = await readUninstallEntries();
  const hasLauncher = entries.some((k) => /^(EA app|Origin)$/i.test(k.values['displayname'] ?? ''));
  const games: Game[] = [];
  for (const k of entries.filter(isEaGame)) {
    const dir = k.values['installlocation'].replace(/"/g, '');
    const ids = contentIds((await readText(path.join(dir, '__Installer', 'installerdata.xml'))) ?? '');
    const id = ids[0] ?? k.name;
    games.push({
      id: `ea:${id}`,
      platform: 'ea',
      platformGameId: id,
      title: k.values['displayname'],
      installed: await exists(dir),
      installPath: dir,
      launch: ids.length
        ? { kind: 'url', url: `origin2://game/launch?offerIds=${ids.join(',')}&autoDownload=1` }
        : { kind: 'folder', path: dir }
    });
  }
  if (games.length === 0 && !hasLauncher) return { platform: 'ea', ok: true, notFound: true, games: [] };
  return {
    platform: 'ea',
    ok: true,
    notes: ['A EA não expõe a biblioteca completa localmente, por isso só mostro os instalados.'],
    games
  };
}
