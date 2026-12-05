import path from 'node:path';
import { promises as fs } from 'node:fs';

const cache = new Map<string, { bytes: number; at: number }>();
const DAY = 24 * 3600_000;

/**
 * Total size of the files under a folder (links are not followed), for games whose
 * launcher doesn't record it. Gives up (undefined) on very large trees or if the
 * folder can't be read. Results are kept for a day.
 */
export async function dirSize(dir: string, maxEntries = 300_000): Promise<number | undefined> {
  const hit = cache.get(dir);
  if (hit && Date.now() - hit.at < DAY) return hit.bytes;
  let bytes = 0;
  let seen = 0;
  const stack = [dir];
  try {
    await fs.access(dir);
    while (stack.length) {
      const d = stack.pop()!;
      let entries: import('node:fs').Dirent[];
      try {
        entries = await fs.readdir(d, { withFileTypes: true });
      } catch {
        if (d === dir) return undefined;
        continue;
      }
      for (const e of entries) {
        if (++seen > maxEntries) return undefined;
        const p = path.join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (e.isFile()) bytes += (await fs.stat(p).catch(() => ({ size: 0 }))).size;
      }
    }
  } catch {
    return undefined;
  }
  cache.set(dir, { bytes, at: Date.now() });
  return bytes;
}
