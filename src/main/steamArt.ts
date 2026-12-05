import path from 'node:path';
import { promises as fs } from 'node:fs';
import { findSteamRoot } from './scanners/steam';

/** Artwork the Steam client keeps locally in appcache/librarycache. */
export type ArtKind = 'capsule' | 'hero' | 'header';

const FILES: Record<ArtKind, string[]> = {
  capsule: ['library_600x900_2x.jpg', 'library_600x900.jpg', 'library_capsule_2x.jpg', 'library_capsule.jpg'],
  hero: ['library_hero_2x.jpg', 'library_hero.jpg'],
  header: ['library_header_2x.jpg', 'library_header.jpg', 'header.jpg']
};

export const ART_SCHEME = 'ghimg';
export const artUrl = (appId: string, kind: ArtKind) => `${ART_SCHEME}://steam/${appId}/${kind}`;

let rootPromise: Promise<string | undefined> | null = null;
const cacheDir = async () => {
  rootPromise ??= findSteamRoot();
  const root = await rootPromise;
  return root ? path.join(root, 'appcache', 'librarycache') : undefined;
};

/**
 * Finds a local art file. Newer clients use librarycache/<appid>/<hash>/<file>,
 * older ones librarycache/<appid>_<file> or librarycache/<appid>/<file>.
 */
// The covers are asked for again on every screen: remember where each one is for a few minutes
const found = new Map<string, { file: string | undefined; at: number }>();

export async function findSteamArt(appId: string, kind: ArtKind, dir?: string): Promise<string | undefined> {
  const k = `${dir ?? ''}|${appId}|${kind}`;
  const hit = found.get(k);
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.file;
  const file = await lookArt(appId, kind, dir);
  found.set(k, { file, at: Date.now() });
  return file;
}

async function lookArt(appId: string, kind: ArtKind, dir?: string): Promise<string | undefined> {
  const base = dir ?? (await cacheDir());
  if (!base || !/^\d+$/.test(appId)) return undefined;
  const names = FILES[kind];
  const appDir = path.join(base, appId);
  const candidates: string[] = [];
  for (const n of names) candidates.push(path.join(base, `${appId}_${n}`), path.join(appDir, n));
  try {
    for (const sub of await fs.readdir(appDir, { withFileTypes: true })) {
      if (sub.isDirectory()) for (const n of names) candidates.push(path.join(appDir, sub.name, n));
    }
  } catch {
    /* no folder for this app */
  }
  // keep preference order: by file name first, then location
  candidates.sort((a, b) => names.indexOf(path.basename(a).replace(`${appId}_`, '')) - names.indexOf(path.basename(b).replace(`${appId}_`, '')));
  for (const c of candidates) {
    try {
      await fs.access(c);
      return c;
    } catch {
      /* try next */
    }
  }
  return undefined;
}
