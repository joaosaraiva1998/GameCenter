import { Game, ScanResult } from '../../shared/types';

const GOG_WEB_LIBRARY = { kind: 'url' as const, url: 'https://www.gog.com/account' };

/** Adds the owned-but-not-installed games from a connected account to a local scan. */
export function mergeOnline(local: ScanResult, online: Game[]): ScanResult {
  const byId = new Map(local.games.map((g) => [g.id, g]));
  for (const g of online) {
    const have = byId.get(g.id);
    if (have) {
      if (!have.coverUrl) have.coverUrl = g.coverUrl;
      if (!have.heroUrl) have.heroUrl = g.heroUrl;
      if (have.titleGuessed) {
        have.title = g.title;
        have.genres ??= g.genres;
        delete have.titleGuessed;
      }
      continue;
    }
    // Without GOG Galaxy the goggalaxy:// links do nothing; send the user to their web library instead.
    if (g.platform === 'gog' && local.notFound) {
      g.install = GOG_WEB_LIBRARY;
      g.launch = GOG_WEB_LIBRARY;
    }
    byId.set(g.id, g);
  }
  return {
    ...local,
    notFound: false,
    notes: (local.notes ?? []).filter((n) => !/Mostro só os instalados|Abre o launcher|Instala o GOG Galaxy|cache do launcher/.test(n)),
    games: [...byId.values()]
  };
}

/** Marks installed Epic games as up to date or with an update, comparing with the latest builds. */
export function applyEpicVersions(r: ScanResult, latest: Map<string, string>): ScanResult {
  for (const g of r.games) {
    if (!g.installed || !g.update?.installedVersion) continue;
    const newest = latest.get(g.platformGameId);
    if (!newest) continue;
    g.update = {
      ...g.update,
      latestVersion: newest,
      status: newest === g.update.installedVersion ? 'upToDate' : 'available'
    };
  }
  return r;
}
