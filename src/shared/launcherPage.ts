import { Action, Game } from './types';

/**
 * The game's page in its launcher or store, without installing or starting anything. Where a
 * launcher has no link to one game's page, it opens the launcher itself.
 */
export function launcherPage(g: Game): Action | undefined {
  const url = (u: string): Action => ({ kind: 'url', url: u });
  const id = encodeURIComponent(g.platformGameId);
  switch (g.platform) {
    case 'steam':
      return url(`steam://nav/games/details/${id}`);
    case 'gog':
      return url(`goggalaxy://openGameView/${id}`);
    case 'epic':
      return url('com.epicgames.launcher://library');
    case 'xbox': {
      const store = g.install?.kind === 'url' && g.install.url.startsWith('ms-windows-store://pdp/') ? g.install : undefined;
      return store ?? url(`ms-windows-store://pdp/?PFN=${id}`);
    }
    case 'battlenet':
      // battlenet://<code> opens the game's tab in the launcher
      return g.install?.kind === 'url' && g.install.url.startsWith('battlenet://') ? g.install : url('battlenet://');
    case 'ea':
      return url('origin2://library/open');
    case 'ubisoft':
      return url('uplay://');
    default:
      return undefined;
  }
}
