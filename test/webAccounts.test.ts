import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ session: { fromPartition: () => ({}) }, BrowserWindow: class {}, app: { getPath: () => '' }, safeStorage: {} }));

const { battlenetGamesFrom, eaGamesFromOwned, ownedUbiEntitlements, parseUbiSession, ubisoftGamesFrom, webPartition } = await import('../src/main/accounts/web');
const { mergeOnline } = await import('../src/main/accounts/merge');

describe('EA, Ubisoft and Battle.net accounts', () => {
  it('keeps each web session in its own saved partition', () => {
    expect(webPartition('ea')).toBe('persist:ea-web');
  });

  it('EA: one game per title, installable through the EA app', () => {
    const g = eaGamesFromOwned([
      { originOfferId: 'Origin.OFR.50.0002694', product: { name: 'Battlefield™ 2042' } },
      { originOfferId: 'Origin.OFR.50.0009999', product: { name: 'Battlefield 2042' } },
      { originOfferId: 'X', product: {} }
    ]);
    expect(g).toHaveLength(1);
    expect(g[0]).toMatchObject({ id: 'ea:Origin.OFR.50.0002694', title: 'Battlefield™ 2042', installed: false });
    expect(g[0].install).toEqual({ kind: 'url', url: 'origin2://game/launch?offerIds=Origin.OFR.50.0002694&autoDownload=1' });
  });

  it('Ubisoft: reads the website session and keeps only owned games', () => {
    expect(parseUbiSession('{"ticket":"t","sessionId":"s","name":"João"}')).toMatchObject({ ticket: 't', sessionId: 's' });
    expect(parseUbiSession('')).toBeUndefined();
    const owned = ownedUbiEntitlements({
      entitlements: [
        { spaceId: 'a', productId: 635, accessLevel: 'Owned', type: 'Game' },
        { spaceId: 'a', productId: 635, accessLevel: 'Owned', type: 'Game' },
        { spaceId: 'b', accessLevel: 'Owned', type: 'Dlc' },
        { spaceId: 'c', accessLevel: 'Shared', type: 'Game' },
        { spaceId: 'd', accessLevel: 'Owned', type: 'Game', availability: 'Expired' }
      ]
    });
    expect(owned.map((e) => e.spaceId)).toEqual(['a']);
    const g = ubisoftGamesFrom(owned, new Map([['a', 'Far Cry 3']]));
    expect(g[0]).toMatchObject({ id: 'ubisoft:635', title: 'Far Cry 3', install: { kind: 'url', url: 'uplay://install/635' } });
  });

  it('Battle.net: known games get their launcher code, duplicates are merged', () => {
    const g = battlenetGamesFrom(
      [
        { titleId: 5730135, localizedGameName: 'World of Warcraft' },
        { titleId: 5730135, localizedGameName: 'World of Warcraft' },
        { titleId: 17459, localizedGameName: 'Diablo III' }
      ],
      [{ localizedGameName: 'Warcraft III: Reign of Chaos' }]
    );
    expect(g.map((x) => x.id)).toEqual(['battlenet:WoW', 'battlenet:D3', 'battlenet:W3']);
    expect(g[1].install).toEqual({ kind: 'url', url: 'battlenet://D3' });
  });

  it('matches account games with installed ones by title, and links to the launcher download when it is missing', () => {
    const local = { platform: 'ea' as const, ok: true, games: [{ id: 'ea:71171', platform: 'ea' as const, platformGameId: '71171', title: 'Battlefield 2042', installed: true }] };
    const online = eaGamesFromOwned([
      { originOfferId: 'O1', product: { name: 'Battlefield™ 2042' } },
      { originOfferId: 'O2', product: { name: 'skate.' } }
    ]);
    expect(mergeOnline(local, online).games.map((x) => x.id)).toEqual(['ea:71171', 'ea:O2']);
    const none = mergeOnline({ platform: 'ea', ok: true, notFound: true, games: [] }, eaGamesFromOwned([{ originOfferId: 'O2', product: { name: 'skate.' } }]));
    expect(none.notFound).toBe(false);
    expect(none.games[0].install).toEqual({ kind: 'url', url: 'https://www.ea.com/ea-app' });
    expect(none.games[0].launch).toBeUndefined();
  });
});
