import path from 'node:path';
import { Game, ScanResult } from '../../shared/types';
import { directChildren, readRegTree, readUninstallEntries, RegKey } from '../util/registry';

const KEY = 'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs';

export function ubisoftGames(installs: RegKey[], uninstall: RegKey[]): Game[] {
  const names = new Map<string, string>();
  for (const u of uninstall) {
    const m = u.name.match(/^Uplay Install (\d+)$/i);
    if (m && u.values['displayname']) names.set(m[1], u.values['displayname']);
  }
  const out: Game[] = [];
  for (const k of installs) {
    const id = k.name;
    const dir = k.values['installdir'];
    if (!dir) continue;
    const title = names.get(id) ?? path.basename(dir.replace(/[\\/]+$/, ''));
    out.push({
      id: `ubisoft:${id}`,
      platform: 'ubisoft',
      platformGameId: id,
      title,
      installed: true,
      installPath: dir,
      launch: { kind: 'url', url: `uplay://launch/${id}/0` },
      install: { kind: 'url', url: `uplay://install/${id}` }
    });
  }
  return out;
}

export async function scanUbisoft(): Promise<ScanResult> {
  const installs = directChildren(await readRegTree(KEY), KEY);
  if (installs.length === 0) {
    const launcher = await readRegTree('HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher');
    return { platform: 'ubisoft', ok: true, notFound: launcher.length === 0, games: [] };
  }
  return {
    platform: 'ubisoft',
    ok: true,
    notes: ['A Ubisoft não expõe a biblioteca completa localmente, por isso só mostro os instalados.'],
    games: ubisoftGames(installs, await readUninstallEntries())
  };
}
