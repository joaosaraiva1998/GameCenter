import { Game, PlatformId } from '../../shared/types';
import { hasPendingUpdate } from './updates';

export type StatusFilter = 'all' | 'installed' | 'notInstalled' | 'favorites' | 'updates' | 'hidden';
export type PlaytimeFilter = 'any' | 'never' | 'lt10' | '10to50' | 'gt50' | 'gt100' | 'gt500' | 'gt1000';
export type SizeFilter = 'any' | 'lt10' | '10to50' | 'gt50' | 'gt100';
export type SortKey = 'az' | 'za' | 'playtime' | 'size' | 'platform' | 'installedFirst';
export type ViewMode = 'grid' | 'compact' | 'list';

export interface Filters {
  query: string;
  platforms: PlatformId[];
  /** Shows games with any of these genres */
  genres: string[];
  status: StatusFilter;
  playtime: PlaytimeFilter;
  size: SizeFilter;
  sort: SortKey;
  view: ViewMode;
}

export const DEFAULT_FILTERS: Filters = {
  query: '',
  platforms: [],
  genres: [],
  status: 'all',
  playtime: 'any',
  size: 'any',
  sort: 'az',
  view: 'grid'
};

/** Number of filters that narrow the list (search, sort and view don't count). */
export function activeFilterCount(f: Filters): number {
  return (
    (f.platforms.length ? 1 : 0) +
    (f.genres.length ? 1 : 0) +
    (f.status !== 'all' ? 1 : 0) +
    (f.playtime !== 'any' ? 1 : 0) +
    (f.size !== 'any' ? 1 : 0)
  );
}

const GB = 1e9;

function matchPlaytime(g: Game, p: PlaytimeFilter): boolean {
  const h = (g.playtimeMinutes ?? 0) / 60;
  switch (p) {
    case 'any':
      return true;
    case 'never':
      return h === 0;
    case 'lt10':
      return h > 0 && h < 10;
    case '10to50':
      return h >= 10 && h <= 50;
    case 'gt50':
      return h > 50;
    case 'gt100':
      return h > 100;
    case 'gt500':
      return h > 500;
    case 'gt1000':
      return h > 1000;
  }
}

function matchSize(g: Game, s: SizeFilter): boolean {
  if (s === 'any') return true;
  if (!g.sizeBytes) return false;
  // Same rounding as the size shown on the card (99,96 GB shows, and counts, as 100,0 GB, so it is in "Mais de 100 GB")
  const gb = Math.round(g.sizeBytes / (GB / 10)) / 10;
  return s === 'lt10' ? gb < 10 : s === '10to50' ? gb >= 10 && gb <= 50 : s === 'gt100' ? gb >= 100 : gb > 50;
}

function normalize(t: string): string {
  return t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

export function applyFilters(games: Game[], f: Filters, favorites: Set<string>, hidden: Set<string>): Game[] {
  const q = normalize(f.query.trim());
  const list = games.filter(
    (g) =>
      (f.status === 'hidden' ? hidden.has(g.id) : !hidden.has(g.id)) &&
      (f.platforms.length === 0 || f.platforms.includes(g.platform)) &&
      (f.genres.length === 0 || (g.genres ?? []).some((x) => f.genres.includes(x))) &&
      (f.status === 'all' ||
        f.status === 'hidden' ||
        (f.status === 'installed' && g.installed) ||
        (f.status === 'notInstalled' && !g.installed) ||
        (f.status === 'favorites' && favorites.has(g.id)) ||
        (f.status === 'updates' && hasPendingUpdate(g))) &&
      matchPlaytime(g, f.playtime) &&
      matchSize(g, f.size) &&
      (!q || normalize(g.title).includes(q))
  );
  const byTitle = (a: Game, b: Game) => a.title.localeCompare(b.title, 'pt', { sensitivity: 'base' });
  const cmp: Record<SortKey, (a: Game, b: Game) => number> = {
    az: byTitle,
    za: (a, b) => byTitle(b, a),
    playtime: (a, b) => (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0) || byTitle(a, b),
    size: (a, b) => (b.sizeBytes ?? 0) - (a.sizeBytes ?? 0) || byTitle(a, b),
    platform: (a, b) => a.platform.localeCompare(b.platform) || byTitle(a, b),
    installedFirst: (a, b) => Number(b.installed) - Number(a.installed) || byTitle(a, b)
  };
  return list.sort(cmp[f.sort]);
}

/** The game shown in the big banner on the home screen. */
export function pickFeatured(games: Game[], favorites: Set<string>): Game | undefined {
  const installed = games.filter((g) => g.installed);
  const pool = installed.length ? installed : games;
  return [...pool].sort(
    (a, b) =>
      Number(favorites.has(b.id)) - Number(favorites.has(a.id)) ||
      Number(!!b.heroUrl) - Number(!!a.heroUrl) ||
      (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0)
  )[0];
}

/** Genres present in the library, most common first. */
export function genreCounts(games: Game[]): [string, number][] {
  const c = new Map<string, number>();
  for (const g of games) for (const x of g.genres ?? []) c.set(x, (c.get(x) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt'));
}
