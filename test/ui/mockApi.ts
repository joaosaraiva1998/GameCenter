import { vi } from 'vitest';
import type { Game, GameCenterApi, LibrarySnapshot, Settings } from '../../src/shared/types';

export const mk = (platform: Game['platform'], title: string, o: Partial<Game> = {}): Game => ({
  id: `${platform}:${title}`,
  platform,
  platformGameId: o.platformGameId ?? title.replace(/\W/g, ''),
  title,
  installed: true,
  launch: { kind: 'url', url: `${platform}://launch/${title}` },
  install: { kind: 'url', url: `${platform}://install/${title}` },
  ...o
});

export function sampleGames(): Game[] {
  return [
    mk('steam', 'Enshrouded', {
      platformGameId: '1203220',
      genres: ['Ação', 'Aventura', 'RPG'],
      playtimeMinutes: 3100,
      sizeBytes: 40e9,
      updateAction: { kind: 'url', url: 'steam://nav/downloads' },
      uninstallAction: { kind: 'url', url: 'steam://uninstall/1203220' },
      update: { status: 'available', remainingBytes: 1527232, updateOnLaunch: true },
      lastPlayed: '2026-12-01T10:00:00Z'
    }),
    mk('steam', 'Palworld', { platformGameId: '1623730', genres: ['Ação', 'Indie'], playtimeMinutes: 2000, sizeBytes: 25e9, update: { status: 'upToDate' } }),
    mk('epic', 'Cyberpunk 2077', {
      platformGameId: 'Ginger',
      genres: ['RPG'],
      sizeBytes: 70e9,
      installPath: 'D:\\Epic Games\\Cyberpunk2077',
      launchFallback: { kind: 'exe', path: 'D:\\Epic Games\\Cyberpunk2077\\bin\\x64\\Cyberpunk2077.exe' },
      updateAction: { kind: 'url', url: 'com.epicgames.launcher://apps/x?action=launch' },
      update: { status: 'available' }
    }),
    mk('epic', 'Alan Wake', { installed: false, genres: ['Aventura'] }),
    mk('gog', 'The Witcher 3', { installed: false, genres: ['RPG'] })
  ];
}

export function installMockApi(games = sampleGames(), settings: Partial<Settings> = {}, extra: LibrarySnapshot['results'] = []) {
  let current: Settings = { manualGames: [], favorites: [], hidden: [], disabledPlatforms: [], ...settings };
  const byPlatform = new Map<string, Game[]>();
  for (const g of games) byPlatform.set(g.platform, [...(byPlatform.get(g.platform) ?? []), g]);
  const snap: LibrarySnapshot = {
    scannedAt: '2026-12-03T23:00:00Z',
    results: [...[...byPlatform].map(([platform, gs]) => ({ platform: platform as Game['platform'], ok: true, games: gs })), ...extra]
  };
  const api = {
    getLibrary: vi.fn(async () => snap),
    rescan: vi.fn(async () => snap),
    onLibraryUpdated: vi.fn(() => () => {}),
    getSettings: vi.fn(async () => current),
    saveSettings: vi.fn(async (s: Settings) => (current = s)),
    run: vi.fn(async () => ({ ok: true })),
    pickExe: vi.fn(async () => null),
    pickImage: vi.fn(async () => 'ghimg://custom/abc.png'),
    logPath: vi.fn(async () => 'C:\\Users\\x\\AppData\\Roaming\\Game Center\\logs\\game-hub.log'),
    openLogs: vi.fn(async () => {}),
    forgetPlatform: vi.fn(async (id: string) => {
      current = {
        ...current,
        favorites: current.favorites.filter((g) => !g.startsWith(`${id}:`)),
        hidden: current.hidden.filter((g) => !g.startsWith(`${id}:`)),
        linkedPlatforms: (current.linkedPlatforms ?? []).filter((p) => p !== id),
        ...(id === 'steam' ? { steamId: '', hasSteamApiKey: false } : {})
      };
      return current;
    }),
    accounts: vi.fn(async () => ({})),
    connectAccount: vi.fn(async () => ({ ok: true })),
    openBrowserLogin: vi.fn(async () => ({ ok: true })),
    submitLoginCode: vi.fn(async () => ({ ok: true })),
    disconnectAccount: vi.fn(async () => {}),
    steamSignIn: vi.fn(async () => ({ ok: false })),
    steamKeepUpdated: vi.fn(async (ids?: string[]) => ({ ok: true, changed: ids?.length ?? 1 })),
    launcherAccount: vi.fn(async (id: string) => (id === 'battlenet' ? { signedIn: true, name: 'j***@gmail.com', open: { kind: 'url', url: 'battlenet://' } } : { signedIn: false, open: { kind: 'url', url: 'origin2://' } })),
    version: '0.0.0-test',
    clipboardLogin: vi.fn(async () => null),
  };
  (window as unknown as { gameCenter: GameCenterApi }).gameCenter = api as unknown as GameCenterApi;
  return { api, settings: () => current };
}
