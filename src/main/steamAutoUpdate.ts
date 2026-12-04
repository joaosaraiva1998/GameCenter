import path from 'node:path';
import { promises as fs } from 'node:fs';
import { shell } from 'electron';
import { run } from './util/exec';
import { findSteamRoot, prepareAutoUpdate, steamManifestFiles } from './scanners/steam';

async function steamRunning(): Promise<boolean> {
  try {
    const out = await run('tasklist.exe', ['/FI', 'IMAGENAME eq steam.exe', '/NH']);
    return /steam\.exe/i.test(out);
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Steam offers no way for other apps to start an update, but games set to
 * "update only on launch" can be switched to "always keep updated". Steam
 * only reads the manifests at start-up and rewrites them on exit, so it has
 * to be closed while we edit and is started again afterwards.
 */
/** Starts the pending Steam updates now: all of them, or only those of `appIds`. */
export async function keepSteamGamesUpdated(appIds?: string[]): Promise<{ ok: boolean; changed: number; error?: string }> {
  const root = await findSteamRoot();
  if (!root) return { ok: false, changed: 0, error: 'Não encontrei a Steam neste PC.' };

  const files = (await steamManifestFiles(root)).filter(
    (f) => !appIds || appIds.includes(path.basename(f).match(/appmanifest_(\d+)\.acf/i)?.[1] ?? '')
  );
  const todo: { file: string }[] = [];
  for (const file of files) {
    const text = await fs.readFile(file, 'utf8').catch(() => '');
    if (prepareAutoUpdate(text) !== null) todo.push({ file });
  }
  if (!todo.length) return { ok: true, changed: 0 };

  const wasRunning = await steamRunning();
  if (wasRunning) {
    await shell.openExternal('steam://exit');
    for (let i = 0; i < 60 && (await steamRunning()); i++) await sleep(1000);
    if (await steamRunning()) return { ok: false, changed: 0, error: 'A Steam não fechou. Fecha-a e tenta outra vez.' };
    await sleep(1500);
  }

  let changed = 0;
  for (const { file } of todo) {
    // Re-read: Steam may have rewritten the manifest while closing.
    const text = await fs.readFile(file, 'utf8').catch(() => '');
    const next = prepareAutoUpdate(text);
    if (next === null) continue;
    await fs.writeFile(file, next, 'utf8');
    changed++;
  }

  const exe = path.join(root, 'steam.exe');
  await shell.openPath(exe).catch(() => undefined);
  return { ok: true, changed };
}
