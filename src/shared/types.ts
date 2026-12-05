export type PlatformId =
  | 'steam'
  | 'epic'
  | 'gog'
  | 'xbox'
  | 'ea'
  | 'ubisoft'
  | 'battlenet'
  | 'other'
  | 'manual';

export const PLATFORM_LABELS: Record<PlatformId, string> = {
  steam: 'Steam',
  epic: 'Epic Games',
  gog: 'GOG',
  xbox: 'Xbox / Microsoft Store',
  ea: 'EA app',
  ubisoft: 'Ubisoft Connect',
  battlenet: 'Battle.net',
  other: 'Outros Launchers',
  manual: 'Adicionados à mão'
};

/** How to start or install a game. */
export type Action =
  | { kind: 'url'; url: string }
  | { kind: 'exe'; path: string; args?: string[]; cwd?: string }
  | { kind: 'folder'; path: string };

export type UpdateStatus = 'upToDate' | 'available' | 'downloading' | 'paused' | 'unknown';

export interface UpdateInfo {
  status: UpdateStatus;
  installedVersion?: string;
  latestVersion?: string;
  /** Bytes still to download for the pending update */
  remainingBytes?: number;
  /** 0..1 when an update has started */
  progress?: number;
  /** ISO date of the last update */
  lastUpdated?: string;
  /** Steam: the update waits for a launch or a click (update-on-launch or paused) */
  updateOnLaunch?: boolean;
}

export interface Game {
  /** Stable id: `${platform}:${platformId}` */
  id: string;
  platform: PlatformId;
  platformGameId: string;
  title: string;
  installed: boolean;
  installPath?: string;
  sizeBytes?: number;
  playtimeMinutes?: number;
  coverUrl?: string;
  /** Tried in order when coverUrl fails to load */
  coverFallbacks?: string[];
  /** Genres from the Steam store, in Portuguese */
  genres?: string[];
  /** Wide artwork for the featured banner */
  heroUrl?: string;
  launch?: Action;
  /** The title was guessed from the install folder; an online library may give the real one */
  titleGuessed?: boolean;
  /** Tried when launch fails, e.g. the game's own exe when the launcher is broken */
  launchFallback?: Action;
  install?: Action;
  update?: UpdateInfo;
  /** ISO date the game was last played, when the platform tells us */
  lastPlayed?: string;
  /** Opens the launcher where the pending update is downloaded */
  updateAction?: Action;
  /** Checks the game files for damage (Steam) */
  verifyAction?: Action;
  /** Starts the game's uninstaller (or opens where the platform uninstalls it) */
  uninstallAction?: Action;
}

export interface ScanResult {
  platform: PlatformId;
  ok: boolean;
  /** Launcher not found on this PC */
  notFound?: boolean;
  error?: string;
  notes?: string[];
  games: Game[];
  /** Platform found on this PC but not linked by the user: `games` is empty */
  unlinked?: { installedCount: number };
}

/** Platforms without an online login: the user links them to show their installed games */
export const LOCAL_PLATFORMS: PlatformId[] = ['xbox', 'epic', 'gog', 'ea', 'ubisoft', 'battlenet', 'other'];

export interface ManualGame {
  id: string;
  title: string;
  exePath: string;
  args?: string;
  coverUrl?: string;
}

export interface Settings {
  /** App language; chosen in the installer on first run, then in Definições */
  language?: 'pt' | 'en';
  /**
   * Only travels renderer → main when the user types a new key ('' removes it).
   * It is kept encrypted in accounts.bin and never written to settings.json
   * nor sent back to the window.
   */
  steamApiKey?: string;
  /** Local-only platforms the user chose to link (see LOCAL_PLATFORMS) */
  linkedPlatforms?: PlatformId[];
  /** Minimizing or closing the window keeps Game Hub next to the clock */
  minimizeToTray?: boolean;
  /** Xbox account: also show games only played (Game Pass, free-to-play, trials), not owned */
  showXboxPlayed?: boolean;
  /** Set by main: a Steam Web API key is saved */
  hasSteamApiKey?: boolean;
  /** SteamID64; auto-detected from loginusers.vdf when empty */
  steamId?: string;
  manualGames: ManualGame[];
  favorites: string[];
  hidden: string[];
  disabledPlatforms: PlatformId[];
  /**
   * Início rows the user turned off in Definições: 'favorites', 'mostPlayed', 'installed',
   * '<platform>:installed' and '<platform>:notInstalled'. Everything else is shown.
   */
  homeHidden?: string[];
  /** Order of the Início rows chosen in Definições (row ids as above); new rows go at the end */
  homeOrder?: string[];
  /** Games started from Game Hub: game id → ISO date */
  lastPlayed?: Record<string, string>;
}

export interface LibrarySnapshot {
  scannedAt: string | null;
  results: ScanResult[];
}

/** Platforms with a browser login in Contas */
export type OnlineAccountId = 'epic' | 'gog' | 'xbox' | 'ea' | 'ubisoft' | 'battlenet';

/** The account signed into a launcher on this PC (EA, Ubisoft, Battle.net, Hytale). Only the name, never tokens. */
export interface LauncherAccount {
  signedIn: boolean;
  /** Display name, with emails masked */
  name?: string;
  /** Opens the launcher so the user can sign in there */
  open?: Action;
}

export interface AccountsStatus {
  epic?: { displayName: string };
  gog?: { displayName: string };
  xbox?: { displayName: string };
  ea?: { displayName: string };
  ubisoft?: { displayName: string };
  battlenet?: { displayName: string };
  /** SteamID found in the local Steam client, if any */
  steamDetectedId?: string;
}

export interface GameCenterApi {
  /** Installed app version (from package.json) */
  version: string;
  getLibrary(): Promise<LibrarySnapshot>;
  rescan(): Promise<LibrarySnapshot>;
  /** Called when covers and genres arrive after a scan. Returns an unsubscribe function. */
  onLibraryUpdated(cb: (s: LibrarySnapshot) => void): () => void;
  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<Settings>;
  run(action: Action): Promise<{ ok: boolean; error?: string }>;
  pickExe(): Promise<string | null>;
  accounts(): Promise<AccountsStatus>;
  connectAccount(id: OnlineAccountId): Promise<{ ok: boolean; error?: string }>;
  /** Opens the platform's login page in the default browser */
  openBrowserLogin(id: OnlineAccountId): Promise<{ ok: boolean; error?: string; url?: string }>;
  /** Finishes a browser login with the code (or page text/address) the user pasted */
  submitLoginCode(id: OnlineAccountId, text: string): Promise<{ ok: boolean; error?: string }>;
  disconnectAccount(id: OnlineAccountId): Promise<void>;
  /** The account signed into that platform's launcher on this PC */
  launcherAccount(id: PlatformId): Promise<LauncherAccount>;
  /** Removes all the app's data about a platform (cache, covers, favourites, settings); returns the new settings */
  forgetPlatform(id: PlatformId): Promise<Settings>;
  /** Lets the user pick a picture on the PC; returns an address the app can show */
  pickImage(): Promise<string | null>;
  /** Where the app's log file is */
  logPath(): Promise<string>;
  /** Shows the log file in Explorer */
  openLogs(): Promise<void>;
  /** The GOG final address if the user just copied it (nothing else from the clipboard) */
  clipboardLogin(id: OnlineAccountId): Promise<string | null>;
  /** Opens Steam's sign-in page and returns the SteamID64. */
  /** Starts pending Steam updates now (all, or the given app ids). Restarts Steam. */
  steamKeepUpdated(appIds?: string[]): Promise<{ ok: boolean; changed: number; error?: string }>;
  steamSignIn(): Promise<{ ok: boolean; steamId?: string; error?: string }>;
}
