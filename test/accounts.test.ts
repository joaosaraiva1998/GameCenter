import { describe, expect, it } from 'vitest';
import { mergeOnline } from '../src/main/accounts/merge';
import { gogFromProducts } from '../src/main/scanners/gog';
import { epicGameFromCatalog } from '../src/main/scanners/epic';
import { ScanResult } from '../src/shared/types';

describe('online libraries', () => {
  it('keeps installed entries and adds owned ones', () => {
    const local: ScanResult = {
      platform: 'epic',
      ok: true,
      notes: ['Mostro só os instalados. Entra com a conta Epic em Contas (“Entrar no navegador”) para veres a biblioteca toda.'],
      games: [{ id: 'epic:Ginger', platform: 'epic', platformGameId: 'Ginger', title: 'Cyberpunk 2077', installed: true }]
    };
    const online = [
      { id: 'epic:Ginger', platform: 'epic' as const, platformGameId: 'Ginger', title: 'Cyberpunk 2077', installed: false, coverUrl: 'https://c/cp.jpg' },
      { id: 'epic:Other', platform: 'epic' as const, platformGameId: 'Other', title: 'Outro', installed: false }
    ];
    const r = mergeOnline(local, online);
    expect(r.games).toHaveLength(2);
    expect(r.games[0]).toMatchObject({ installed: true, coverUrl: 'https://c/cp.jpg' });
    expect(r.notes).toEqual([]);
  });

  it('drops the "only installed" note of every platform once the account is linked', () => {
    for (const note of [
      'Só mostro os instalados. A Microsoft não expõe a biblioteca completa localmente.',
      'A EA não expõe a biblioteca completa localmente, por isso só mostro os instalados.'
    ])
      expect(mergeOnline({ platform: 'xbox', ok: true, notes: [note], games: [] }, []).notes).toEqual([]);
  });

  it('sends GOG installs to the web library when Galaxy is missing', () => {
    const local: ScanResult = { platform: 'gog', ok: true, notFound: true, games: [] };
    const r = mergeOnline(local, gogFromProducts([{ id: 1, title: 'Gwent', game_type: 'game' }]));
    expect(r.notFound).toBe(false);
    expect(r.games[0].install).toEqual({ kind: 'url', url: 'https://www.gog.com/account' });
  });

  it('filters GOG DLC and fixes protocol-relative images', () => {
    const g = gogFromProducts([
      { id: 1, title: 'Game', game_type: 'game', images: { logo2x: '//images.gog.com/a.jpg' } },
      { id: 2, title: 'DLC', game_type: 'dlc' }
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].coverUrl).toBe('https://images.gog.com/a.jpg');
  });

  it('turns Epic catalog items into games and skips DLC', () => {
    const base = { id: 'i', namespace: 'n', title: 'T', categories: [{ path: 'games' }], releaseInfo: [{ appId: 'App' }] };
    expect(epicGameFromCatalog(base)).toMatchObject({ id: 'epic:App', installed: false });
    expect(epicGameFromCatalog({ ...base, mainGameItem: {} })).toBeNull();
  });
});

import { steamIdFromReturn } from '../src/main/accounts/steam';
describe('steam openid', () => {
  it('reads the SteamID from the return URL', () => {
    const u = new URL('http://127.0.0.1:5000/steam?openid.claimed_id=' + encodeURIComponent('https://steamcommunity.com/openid/id/76561198000000001'));
    expect(steamIdFromReturn(u)).toBe('76561198000000001');
    expect(steamIdFromReturn(new URL('http://127.0.0.1/steam'))).toBeUndefined();
  });
});

import { tidyXbox } from '../src/main/library';

describe('Xbox account games', () => {
  const game = (platform: string, title: string, installed: boolean) =>
    ({ id: `${platform}:${title}`, platform, platformGameId: title, title, installed }) as never;
  const results = () =>
    [
      { platform: 'steam', ok: true, games: [game('steam', 'Palworld', true)] },
      { platform: 'xbox', ok: true, games: [game('xbox', 'Palworld', false), game('xbox', 'Starfield', false), game('xbox', 'Halo Wars', true)] }
    ] as never as import('../src/shared/types').ScanResult[];
  it('only played games (not owned) stay hidden unless the user asks', () => {
    const r = results();
    tidyXbox(r, false);
    expect(r[1].games.map((g) => g.title)).toEqual(['Halo Wars']);
  });
  it('never shows an Xbox copy of a game already in the library from another platform', () => {
    const r = results();
    tidyXbox(r, true);
    expect(r[1].games.map((g) => g.title)).toEqual(['Starfield', 'Halo Wars']);
  });
});
