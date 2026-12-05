import { Game } from '../shared/types';
import { knownGenre, normalizeGenres } from '../shared/genres';

/**
 * Genres and artwork from the Steam store. Steam games use their own app id;
 * games from other platforms are matched by name with the store search.
 */
export interface Meta {
  steamAppId?: string;
  genres?: string[];
  /** Version of the genre lookup (2: Steam user tags too, e.g. Tiros, Terror, Jogos de plataformas) */
  genresV?: number;
  cover?: string;
  hero?: string;
  header?: string;
  /** epoch ms; failed lookups are retried after a week */
  fetchedAt: number;
  ok: boolean;
  error?: string;
  /** Where the artwork came from when the game isn't on Steam */
  source?: 'wikipedia';
  /** Version of the Wikipedia fallback that was tried (for failed lookups); older ones are retried */
  wikiTried?: boolean | number;
}

export type MetaCache = Record<string, Meta>;

const RETRY_MS = 7 * 24 * 3600_000;
const REFRESH_MS = 60 * 24 * 3600_000;
const ASSETS = 'https://shared.cloudflare.steamstatic.com/store_item_assets/';

export function normalizeTitle(t: string): string {
  return t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/\b(game of the year|goty|definitive|deluxe|ultimate|complete|standard|enhanced|remastered|director'?s cut)( edition)?\b/g, '')
    .replace(/\bedition\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Shorter query for the store search: drops editions, test builds and taglines after a dash or bar. */
export function searchTerm(title: string): string {
  return title
    .replace(/[™®©]/g, '')
    .split(/\s[–—|-]\s|\s\|/)[0]
    .replace(/\b(tech beta|public test(ing)?|beta|demo|playtest)\b/gi, '')
    .replace(/[:,]?\s*(game of the year|goty|definitive|deluxe|ultimate|complete|standard|enhanced|remastered|director'?s cut)( edition)?\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Picks the store search result that is really the same game. */
export function bestMatch(title: string, items: { id: number; name: string }[]): number | undefined {
  const full = normalizeTitle(title);
  const short = normalizeTitle(searchTerm(title));
  return matchOne(full, items) ?? (short !== full ? matchOne(short, items) : undefined);
}

function matchOne(want: string, items: { id: number; name: string }[]): number | undefined {
  if (!want) return undefined;
  const exact = items.find((i) => normalizeTitle(i.name) === want);
  if (exact) return exact.id;
  // Same game with extra words ("Remake", a subtitle), but not a sequel ("2", "II")
  const sequel = /^(\d+|i{1,3}|iv|v|vi{0,3}|ix|x)\b/;
  const prefix = items.find((i) => {
    const n = normalizeTitle(i.name);
    if (n.length < 4) return false;
    const [short, long] = n.length < want.length ? [n, want] : [want, n];
    return long.startsWith(short + ' ') && !sequel.test(long.slice(short.length + 1));
  });
  return prefix?.id;
}

export function needsLookup(g: Game, m: Meta | undefined, now = Date.now()): boolean {
  if (g.platform === 'manual' && !g.title) return false;
  if (!m) return true;
  if (!m.ok && !m.error) return true; // failed before the search was improved
  if (!m.ok && m.error === NO_STEAM_MATCH && m.wikiTried !== WIKI_VERSION) return true; // older or no Wikipedia fallback
  if (m.ok && m.steamAppId && m.genresV !== GENRES_VERSION) return true; // found before the genres from tags
  return now - m.fetchedAt > (m.ok ? REFRESH_MS : RETRY_MS);
}

const NO_STEAM_MATCH = 'sem correspondência na loja Steam';
const WIKI_VERSION = 2; // 2: also non-free covers (pilicense=any)
const GENRES_VERSION = 2;

interface WikiPage {
  index: number;
  title: string;
  original?: { source: string };
  pageprops?: { 'wikibase-shortdesc'?: string };
}

/** The Wikipedia article for the game, if one of the search results really is it. */
export function pickWikiPage(title: string, pages: WikiPage[]): string | undefined {
  const want = normalizeTitle(searchTerm(title));
  if (!want) return undefined;
  const sorted = [...pages].sort((a, b) => a.index - b.index);
  const hit = sorted.find((p) => {
    const desc = p.pageprops?.['wikibase-shortdesc'] ?? '';
    if (!/video game|jogo/i.test(desc) || !p.original?.source) return false;
    const name = normalizeTitle(p.title.replace(/\s*\((\d{4} )?video game\)$/i, ''));
    return name === want || name.startsWith(want + ' ');
  });
  // SVG logos don't fit a cover tile
  return hit && !/\.svg$/i.test(hit.original!.source) ? hit.original!.source : undefined;
}

/** Cover art from Wikipedia, for games that aren't sold on Steam (Battle.net, Hytale…). */
async function wikiCover(title: string): Promise<string | undefined> {
  const q = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: `${searchTerm(title)} video game`,
    gsrlimit: '5',
    prop: 'pageimages|pageprops',
    piprop: 'original',
    // Game covers are non-free files, which pageimages leaves out by default
    pilicense: 'any',
    ppprop: 'wikibase-shortdesc'
  });
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${q}`, { headers: { 'User-Agent': 'GameHub/1.0 (desktop game library)' } });
  if (!res.ok) return undefined;
  const j = (await res.json()) as { query?: { pages?: Record<string, WikiPage> } };
  return pickWikiPage(title, Object.values(j.query?.pages ?? {}));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson<T>(url: string): Promise<T | undefined> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { 'Accept-Language': 'pt-PT,pt;q=0.9' } });
    if (res.status === 429) {
      await sleep(30_000 * (attempt + 1)); // store API rate limit
      continue;
    }
    if (!res.ok) return undefined;
    return (await res.json()) as T;
  }
  return undefined;
}

async function searchStore(title: string): Promise<string | undefined> {
  const j = await getJson<{ items?: { id: number; name: string; type: string }[] }>(
    `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(searchTerm(title))}&l=portuguese&cc=PT`
  );
  const id = bestMatch(title, (j?.items ?? []).filter((i) => i.type === 'app'));
  return id ? String(id) : undefined;
}

async function appDetails(appId: string): Promise<{ genres?: string[]; header?: string } | undefined> {
  const j = await getJson<Record<string, { success: boolean; data?: { genres?: { description: string }[]; header_image?: string } }>>(
    `https://store.steampowered.com/api/appdetails?appids=${appId}&l=portuguese&cc=PT`
  );
  const d = j?.[appId];
  if (!d?.success) return undefined;
  return { genres: d.data?.genres?.map((g) => g.description), header: d.data?.header_image };
}

interface Assets {
  asset_url_format?: string;
  library_capsule?: string;
  library_capsule_2x?: string;
  library_hero?: string;
  library_hero_2x?: string;
}

/** Vertical cover, hero and the main user tags, with the hashed paths newer games use. */
async function storeItem(appId: string): Promise<{ cover?: string; hero?: string; tagIds?: number[] }> {
  const input = {
    ids: [{ appid: Number(appId) }],
    context: { language: 'portuguese', country_code: 'PT' },
    data_request: { include_assets: true, include_tag_count: 20 }
  };
  const j = await getJson<{ response?: { store_items?: { assets?: Assets; tagids?: number[]; tags?: { tagid: number }[] }[] } }>(
    `https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`
  );
  const item = j?.response?.store_items?.[0];
  const tagIds = item?.tags?.map((t) => t.tagid) ?? item?.tagids;
  const a = item?.assets;
  if (!a?.asset_url_format) return { tagIds };
  const url = (f?: string) => (f ? ASSETS + a.asset_url_format!.replace('${FILENAME}', f) : undefined);
  return { cover: url(a.library_capsule_2x ?? a.library_capsule), hero: url(a.library_hero_2x ?? a.library_hero), tagIds };
}

/** Steam tag id → English name, fetched once per run (the list is the same for every game). */
let tagNames: Promise<Map<number, string>> | undefined;
function steamTagNames(): Promise<Map<number, string>> {
  tagNames ??= getJson<{ response?: { tags?: { tagid: number; name: string }[] } }>(
    'https://api.steampowered.com/IStoreService/GetTagList/v1/?language=english'
  ).then((j) => {
    const tags = j?.response?.tags ?? [];
    if (!tags.length) tagNames = undefined; // try again with the next game
    return new Map(tags.map((t) => [t.tagid, t.name]));
  });
  return tagNames;
}

/** Store genres plus the user tags that are genres the app knows (Tiros, Terror, Jogos de plataformas…). */
export function genresFrom(storeGenres: string[] | undefined, tagIds: number[] | undefined, names: Map<number, string>): string[] {
  const fromTags = (tagIds ?? []).flatMap((id) => {
    const n = names.get(id);
    return n && knownGenre(n).length ? [n] : [];
  });
  return normalizeGenres([...(storeGenres ?? []), ...fromTags]);
}

export async function lookup(g: Game): Promise<Meta> {
  const now = Date.now();
  try {
    const appId = g.platform === 'steam' ? g.platformGameId : await searchStore(g.title);
    if (!appId) {
      const cover = await wikiCover(g.title).catch(() => undefined);
      if (cover) return { cover, source: 'wikipedia', fetchedAt: now, ok: true };
      return { fetchedAt: now, ok: false, error: NO_STEAM_MATCH, wikiTried: WIKI_VERSION };
    }
    const [details, item, names] = await Promise.all([
      appDetails(appId),
      storeItem(appId).catch(() => ({}) as Awaited<ReturnType<typeof storeItem>>),
      steamTagNames().catch(() => new Map<number, string>())
    ]);
    const { tagIds, ...assets } = item;
    const genres = genresFrom(details?.genres, tagIds, names);
    return {
      steamAppId: appId,
      genres: genres.length ? genres : undefined,
      // Without the tag names the lookup is retried on the next start
      genresV: names.size ? GENRES_VERSION : undefined,
      header: details?.header,
      ...assets,
      fetchedAt: now,
      ok: !!details
    };
  } catch (e) {
    return { fetchedAt: now, ok: false, error: (e as Error).message };
  }
}

/** Adds cached genres and artwork to a game (mutates and returns it). */
export function applyMeta(g: Game, m: Meta | undefined): Game {
  if (!m) {
    if (g.genres?.length) g.genres = normalizeGenres(g.genres);
    return g;
  }
  // Store genres first, then what the platform itself sent (Xbox), in the app's names
  const genres = normalizeGenres([...(m.genres ?? []), ...(g.genres ?? [])]);
  if (genres.length) g.genres = genres;
  // Store cover first (right shape, works for new games), then what we had, then the wide header
  const chain = [m.cover, ...(g.coverFallbacks ?? []), m.header].filter((u): u is string => !!u && u !== g.coverUrl);
  const unique = [...new Set(chain)];
  if (!g.coverUrl) g.coverUrl = unique.shift();
  g.coverFallbacks = unique;
  if (!g.heroUrl && m.hero) g.heroUrl = m.hero;
  return g;
}
