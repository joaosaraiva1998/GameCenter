import { describe, expect, it } from 'vitest';
import { launcherPage } from '../src/shared/launcherPage';
import { Game } from '../src/shared/types';

const g = (platform: Game['platform'], id: string, extra: Partial<Game> = {}): Game => ({ id: `${platform}:${id}`, platform, platformGameId: id, title: 'X', installed: false, ...extra });

describe('Abrir no launcher', () => {
  it('opens the game page, also for games not installed', () => {
    expect(launcherPage(g('steam', '1091500'))).toEqual({ kind: 'url', url: 'steam://nav/games/details/1091500' });
    expect(launcherPage(g('gog', '1207658924'))).toEqual({ kind: 'url', url: 'goggalaxy://openGameView/1207658924' });
    expect(launcherPage(g('xbox', 'A.B_1'))).toEqual({ kind: 'url', url: 'ms-windows-store://pdp/?PFN=A.B_1' });
    expect(launcherPage(g('battlenet', 'D3', { install: { kind: 'url', url: 'battlenet://D3' } }))).toEqual({ kind: 'url', url: 'battlenet://D3' });
    expect(launcherPage(g('manual', 'x'))).toBeUndefined();
  });
});
