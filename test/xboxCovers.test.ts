import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' }, safeStorage: {}, BrowserWindow: class {}, session: {}, shell: {} }));
const { xboxFromTitles } = await import('../src/main/accounts/xbox');

describe('Xbox covers', () => {
  it('asks for the images over https (the window blocks http)', () => {
    const [g] = xboxFromTitles([
      { type: 'Game', pfn: 'X_1', name: 'Jogo', devices: ['PC'], images: [{ type: 'Poster', url: 'http://store-images.s-microsoft.com/image/apps.1' }], displayImage: 'http://x/y' }
    ]);
    expect(g.coverUrl).toBe('https://store-images.s-microsoft.com/image/apps.1');
  });
});

describe('Xbox install link', () => {
  it('opens the game page in the Store by its package name when there is no productId', () => {
    const [g] = xboxFromTitles([{ type: 'Game', pfn: 'Codemasters.DiRT5_4cfye3zbe1gaw', name: 'DIRT 5', devices: ['PC'] }]);
    expect(g.install).toEqual({ kind: 'url', url: 'ms-windows-store://pdp/?PFN=Codemasters.DiRT5_4cfye3zbe1gaw' });
  });
});
