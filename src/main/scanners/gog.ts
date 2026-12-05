import { t as tr } from '../../shared/i18n';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import initSqlJs from 'sql.js';
import { Game, ScanResult } from '../../shared/types';
import { directChildren, readRegTree, RegKey } from '../util/registry';
import { env, exists } from '../util/fs';

const GOG_GAMES_KEY = 'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\GOG.com\\Games';

function gogInstall(id: string): Game['install'] {
  return { kind: 'url', url: `goggalaxy://openGameView/${id}` };
}

export function gogFromRegistry(k: RegKey): Game | null {
  const v = k.values;
  const id = v['gameid'] || k.name;
  const title = v['gamename'] || v['startmenu'];
  if (!title) return null;
  if (v['dependsongame'] && v['dependsongame'] !== id) return null; // DLC
  const dir = v['path'];
  const exe = v['exe'] || (dir && v['exefile'] ? path.join(dir, v['exefile']) : undefined);
  return {
    id: `gog:${id}`,
    platform: 'gog',
    platformGameId: id,
    title,
    installed: true,
    installPath: dir,
    launch: exe
      ? { kind: 'exe', path: exe, cwd: v['workingdir'] || dir, args: v['launchparam'] ? v['launchparam'].split(' ') : [] }
      : gogInstall(id),
    install: gogInstall(id)
  };
}

interface Row {
  releaseKey: string;
  type: string;
  value: string;
}

/** Turns rows from Galaxy's GamePieces table into owned GOG games. */
export function gogFromGalaxyRows(rows: Row[], dlcKeys: Set<string>): Game[] {
  const byKey = new Map<string, { title?: string; cover?: string }>();
  for (const r of rows) {
    if (!r.releaseKey.startsWith('gog_') || dlcKeys.has(r.releaseKey)) continue;
    const e = byKey.get(r.releaseKey) ?? {};
    try {
      const v = JSON.parse(r.value);
      if ((r.type === 'title' || r.type === 'originalTitle') && v?.title) e.title ??= v.title;
      if ((r.type === 'originalImages' || r.type === 'images') && v?.verticalCover) e.cover ??= v.verticalCover;
    } catch {
      /* ignore malformed piece */
    }
    byKey.set(r.releaseKey, e);
  }
  const out: Game[] = [];
  for (const [key, e] of byKey) {
    if (!e.title) continue;
    const id = key.slice(4);
    out.push({
      id: `gog:${id}`,
      platform: 'gog',
      platformGameId: id,
      title: e.title,
      installed: false,
      coverUrl: e.cover,
      install: gogInstall(id),
      launch: gogInstall(id)
    });
  }
  return out;
}

export async function readGalaxyDb(dbPath: string): Promise<Game[]> {
  const SQL = await initSqlJs({ locateFile: (f) => require.resolve(`sql.js/dist/${f}`) });
  const db = new SQL.Database(await fs.readFile(dbPath));
  try {
    const res = db.exec(`
      SELECT gp.releaseKey, t.type, gp.value
      FROM LibraryReleases lr
      JOIN GamePieces gp ON gp.releaseKey = lr.releaseKey
      JOIN GamePieceTypes t ON t.id = gp.gamePieceTypeId
      WHERE lr.releaseKey LIKE 'gog_%' AND t.type IN ('title','originalTitle','originalImages','images')`);
    const rows: Row[] = (res[0]?.values ?? []).map((r) => ({
      releaseKey: String(r[0]),
      type: String(r[1]),
      value: String(r[2])
    }));
    const dlc = new Set<string>();
    try {
      const d = db.exec(`SELECT releaseKey FROM ReleaseProperties WHERE isDlc = 1`);
      for (const r of d[0]?.values ?? []) dlc.add(String(r[0]));
    } catch {
      /* older schema */
    }
    return gogFromGalaxyRows(rows, dlc);
  } finally {
    db.close();
  }
}

export async function scanGog(): Promise<ScanResult> {
  const reg = directChildren(await readRegTree(GOG_GAMES_KEY), GOG_GAMES_KEY);
  const dbPath = path.join(env('ProgramData', 'C:\\ProgramData'), 'GOG.com', 'Galaxy', 'storage', 'galaxy-2.0.db');
  const hasDb = await exists(dbPath);
  if (reg.length === 0 && !hasDb) return { platform: 'gog', ok: true, notFound: true, games: [] };

  const notes: string[] = [];
  const games = new Map<string, Game>();
  if (hasDb) {
    try {
      for (const g of await readGalaxyDb(dbPath)) games.set(g.platformGameId, g);
    } catch (e) {
      notes.push(tr('Não consegui ler a base de dados do GOG Galaxy: {error}', { error: (e as Error).message }));
    }
  } else {
    notes.push('Mostro só os instalados. Entra com a conta GOG em Contas para veres a biblioteca toda.');
  }
  for (const k of reg) {
    const g = gogFromRegistry(k);
    if (!g) continue;
    const owned = games.get(g.platformGameId);
    games.set(g.platformGameId, { ...g, coverUrl: owned?.coverUrl });
  }
  return { platform: 'gog', ok: true, notes, games: [...games.values()] };
}

export interface GogProduct {
  id: number;
  title: string;
  game_type?: string;
  images?: { logo2x?: string; logo?: string; background?: string };
}

/** Owned games from api.gog.com/products, skipping DLC and packs. */
export function gogFromProducts(products: GogProduct[]): Game[] {
  return products
    .filter((p) => p && p.title && (!p.game_type || p.game_type === 'game'))
    .map((p) => {
      const id = String(p.id);
      const img = p.images?.logo2x ?? p.images?.logo;
      const bg = p.images?.background;
      return {
        id: `gog:${id}`,
        platform: 'gog' as const,
        platformGameId: id,
        title: p.title,
        installed: false,
        coverUrl: img ? (img.startsWith('//') ? `https:${img}` : img) : undefined,
        heroUrl: bg ? (bg.startsWith('//') ? `https:${bg}` : bg) : undefined,
        install: gogInstall(id),
        launch: gogInstall(id)
      };
    });
}
