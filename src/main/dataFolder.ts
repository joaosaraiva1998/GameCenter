import path from 'node:path';
import { statSync } from 'node:fs';

/** Last time the app wrote its data in this folder (0 when it has none). */
function lastUsed(dir: string): number {
  let newest = 0;
  for (const f of ['settings.json', 'library.json', 'accounts.bin']) {
    try {
      newest = Math.max(newest, statSync(path.join(dir, f)).mtimeMs);
    } catch {
      /* not there */
    }
  }
  return newest;
}

/**
 * The app used to be called "Game Center" and keeps using that folder when it has data.
 * If both folders have data (it once started in "Game Hub" by mistake), the one used last
 * wins, so the accounts linked most recently are the ones that stay. Folders are never
 * mixed: accounts are encrypted with a key that lives in the folder itself.
 */
export function pickDataFolder(appData: string, current: string): { dir: string; reason: string } {
  const legacy = path.join(appData, 'Game Center');
  const a = lastUsed(legacy);
  const b = lastUsed(current);
  if (a === 0) return { dir: current, reason: 'sem dados em Game Center' };
  if (b > a) return { dir: current, reason: `Game Hub usada mais recentemente (${new Date(b).toISOString()})` };
  return { dir: legacy, reason: `Game Center usada mais recentemente (${new Date(a).toISOString()})` };
}
