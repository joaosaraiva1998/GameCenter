import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' }, safeStorage: {}, BrowserWindow: class {}, session: {} }));

const { parseEpicCode } = await import('../src/main/accounts/epic');
const { parseGogCode } = await import('../src/main/accounts/gog');
const { parseXboxCode, xboxFromTitles, XBOX_BROWSER_LOGIN } = await import('../src/main/accounts/xbox');

describe('browser login codes', () => {
  const code = '0123456789abcdef0123456789abcdef';
  it('Epic: accepts the page JSON, a fragment of it, or just the code', () => {
    expect(parseEpicCode(`{"warning":"Do not share","redirectUrl":"x","authorizationCode":"${code}","sid":null}`)).toBe(code);
    expect(parseEpicCode(`"authorizationCode": "${code}",`)).toBe(code);
    expect(parseEpicCode(`  ${code}\n`)).toBe(code);
    expect(parseEpicCode('{"authorizationCode":null}')).toBeUndefined();
    expect(parseEpicCode('olá')).toBeUndefined();
  });
  it('GOG: accepts the final address or just the code', () => {
    const c = 'AbC-123_xyzAbC-123_xyz';
    expect(parseGogCode(`https://embed.gog.com/on_login_success?origin=client&code=${c}`)).toBe(c);
    expect(parseGogCode(`embed.gog.com/on_login_success?origin=client&code=${c}`)).toBe(c);
    expect(parseGogCode(c)).toBe(c);
    expect(parseGogCode('https://embed.gog.com/on_login_success?origin=client')).toBeUndefined();
  });
  it('Xbox: accepts the final Microsoft address or just the code', () => {
    const c = 'M.C507_BAY.2.U.1a2b3c4d-0000-1111-2222-333344445555';
    expect(parseXboxCode(`https://login.live.com/oauth20_desktop.srf?code=${c}&lc=2070`)).toBe(c);
    expect(parseXboxCode(c)).toBe(c);
    expect(parseXboxCode('https://login.live.com/oauth20_desktop.srf?error=access_denied')).toBeUndefined();
    expect(XBOX_BROWSER_LOGIN).toContain('login.live.com/oauth20_authorize.srf');
  });
});

describe('Xbox account library', () => {
  it('keeps PC games, with art, genres and a Store link', () => {
    const games = xboxFromTitles([
      {
        name: 'Forza Horizon 5',
        pfn: 'Microsoft.624F8B84B80_8wekyb3d8bbwe',
        type: 'Game',
        devices: ['PC', 'XboxSeries'],
        productId: '9NKX70BBCDRN',
        images: [{ type: 'Poster', url: 'https://img/poster' }, { type: 'SuperHeroArt', url: 'https://img/hero' }],
        detail: { genres: ['Racing & flying'] }
      },
      { name: 'Halo 5', pfn: 'Microsoft.Halo5_8wekyb3d8bbwe', type: 'Game', devices: ['XboxOne'] },
      { name: 'Netflix', pfn: 'Netflix_x', type: 'App', devices: ['PC'] },
      { name: 'Jogo da Steam', pfn: null, type: 'Game', devices: ['PC'] }
    ]);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      id: 'xbox:Microsoft.624F8B84B80_8wekyb3d8bbwe',
      installed: false,
      coverUrl: 'https://img/poster',
      heroUrl: 'https://img/hero',
      genres: ['Corridas'],
      install: { kind: 'url', url: 'ms-windows-store://pdp/?ProductId=9NKX70BBCDRN' }
    });
  });
});
