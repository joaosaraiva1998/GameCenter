import path from 'node:path';
import { promises as fs } from 'node:fs';
import { Action, LauncherAccount, LibrarySnapshot, PlatformId } from '../../shared/types';
import { env, exists, readText } from '../util/fs';
import { readUninstallEntries } from '../util/registry';

/**
 * Epic, GOG Galaxy, EA, Ubisoft, Battle.net and Hytale can be linked with the account the
 * user signed into in the launcher on this PC: only whether there is a session (and its name,
 * when it is in plain text) is read, never tokens, and the user confirms before linking.
 */

/** "joao@gmail.com" → "j***@gmail.com" */
export function maskEmail(s: string): string {
  const m = s.match(/^(.)[^@]*(@.+)$/);
  return m ? `${m[1]}***${m[2]}` : s;
}

/** Battle.net.config is JSON; SavedAccountNames is a comma-separated list. */
export function battlenetAccountName(json: string): string | undefined {
  try {
    const names = (JSON.parse(json) as { Client?: { SavedAccountNames?: string } }).Client?.SavedAccountNames;
    const first = names?.split(',')[0]?.trim();
    return first ? maskEmail(first) : undefined;
  } catch {
    return undefined;
  }
}

/** username from Ubisoft Connect's settings.yaml (in the "user:" or "masters:" block). */
export function ubisoftUserName(yaml: string): string | undefined {
  let block = '';
  for (const line of yaml.split(/\r?\n/)) {
    if (/^\S/.test(line)) block = line.match(/^(\w+):\s*$/)?.[1] ?? '';
    else if (block === 'user' || block === 'masters') {
      const m = line.match(/^\s+username:\s*"?([^"\s][^"]*?)"?\s*$/);
      if (m) return m[1].includes('@') ? maskEmail(m[1]) : m[1];
    }
  }
  return undefined;
}

/** The EA app keeps one user_<id>.ini per signed-in account; there is no name in plain text. */
export function eaUserId(files: string[]): string | undefined {
  return files.map((f) => f.match(/^user_(\d+)\.ini$/i)?.[1]).find(Boolean);
}

/** GOG Galaxy keeps a web cache folder per signed-in user, named by the numeric user id. */
export function gogUserId(dirs: string[]): string | undefined {
  return dirs.find((d) => /^\d{6,}$/.test(d));
}

/**
 * The Epic Games Launcher remembers a signed-in user in [RememberMe] of GameUserSettings.ini.
 * Only the Enable flag is looked at: the Data line (the launcher's own encrypted login) is never read.
 */
export function epicRemembered(ini: string): boolean {
  let section = '';
  for (const line of ini.split(/\r?\n/)) {
    const h = line.match(/^\s*\[(.+)\]\s*$/);
    if (h) section = h[1];
    else if (section === 'RememberMe' && /^\s*Enable\s*=\s*True\s*$/i.test(line)) return true;
  }
  return false;
}

const LOCAL = () => env('LOCALAPPDATA', '');
const PROGRAMDATA = () => env('PROGRAMDATA', 'C:\\ProgramData');
const ROAMING = () => env('APPDATA', '');

async function hytaleAccount(lib: LibrarySnapshot): Promise<boolean> {
  const dirs: string[] = lib.results
    .filter((r) => r.platform === 'other')
    .flatMap((r) => r.games)
    .filter((g) => /hytale/i.test(g.title) && g.installPath)
    .flatMap((g) => [g.installPath!, path.dirname(g.installPath!)]);
  // Unlinked platforms have no games in the library, so also look where the registry says it's installed
  for (const k of await readUninstallEntries().catch(() => [])) {
    if (!/hytale/i.test(k.values['displayname'] ?? '')) continue;
    const loc = k.values['installlocation'] || path.dirname((k.values['uninstallstring'] ?? '').replace(/^"([^"]+)".*$/, '$1'));
    if (loc && loc !== '.') dirs.push(loc, path.dirname(loc), path.dirname(path.dirname(loc)));
  }
  for (const d of [...dirs, path.join(ROAMING(), 'Hytale'), path.join(LOCAL(), 'Hytale')])
    if (await exists(path.join(d, 'account.dat'))) return true;
  return false;
}

function hytaleLauncher(lib: LibrarySnapshot): Action | undefined {
  return lib.results.find((r) => r.platform === 'other')?.games.find((g) => /hytale/i.test(g.title))?.launch;
}

export const LAUNCHER_ACTIONS: Partial<Record<PlatformId, Action>> = {
  ea: { kind: 'url', url: 'origin2://' },
  ubisoft: { kind: 'url', url: 'uplay://' },
  battlenet: { kind: 'url', url: 'battlenet://' },
  gog: { kind: 'url', url: 'goggalaxy://' },
  epic: { kind: 'url', url: 'com.epicgames.launcher://store' }
};

export async function launcherAccount(id: PlatformId, lib: LibrarySnapshot): Promise<LauncherAccount> {
  switch (id) {
    case 'battlenet': {
      const text = await readText(path.join(ROAMING(), 'Battle.net', 'Battle.net.config'));
      const name = text ? battlenetAccountName(text) : undefined;
      return { signedIn: !!name, name, open: LAUNCHER_ACTIONS.battlenet };
    }
    case 'ubisoft': {
      const dir = path.join(LOCAL(), 'Ubisoft Game Launcher');
      const text = await readText(path.join(dir, 'settings.yaml'));
      const name = text ? ubisoftUserName(text) : undefined;
      // Newer versions keep the session only in their encrypted files (never read, only checked)
      const session = name ? true : (await exists(path.join(dir, 'user.vdat'))) || (await exists(path.join(dir, 'ConnectSecureStorage.dat')));
      return { signedIn: session, name: name ?? (session ? 'conta Ubisoft' : undefined), open: LAUNCHER_ACTIONS.ubisoft };
    }
    case 'ea': {
      const files = await fs.readdir(path.join(LOCAL(), 'Electronic Arts', 'EA Desktop')).catch(() => [] as string[]);
      const uid = eaUserId(files);
      return { signedIn: !!uid, name: uid ? `conta EA n.º …${uid.slice(-4)}` : undefined, open: LAUNCHER_ACTIONS.ea };
    }
    case 'epic': {
      // Older launchers keep it under Windows, newer ones under WindowsEditor
      let signedIn = false;
      for (const dir of ['Windows', 'WindowsEditor']) {
        const ini = await readText(path.join(LOCAL(), 'EpicGamesLauncher', 'Saved', 'Config', dir, 'GameUserSettings.ini'));
        if (ini && epicRemembered(ini)) signedIn = true;
      }
      return { signedIn, name: signedIn ? 'conta Epic' : undefined, open: LAUNCHER_ACTIONS.epic };
    }
    case 'gog': {
      const dirs = await fs.readdir(path.join(PROGRAMDATA(), 'GOG.com', 'Galaxy', 'webcache')).catch(() => [] as string[]);
      const uid = gogUserId(dirs);
      return { signedIn: !!uid, name: uid ? `conta GOG n.º …${uid.slice(-4)}` : undefined, open: LAUNCHER_ACTIONS.gog };
    }
    case 'other': {
      const signedIn = await hytaleAccount(lib);
      return { signedIn, name: signedIn ? 'conta Hytale' : undefined, open: hytaleLauncher(lib) };
    }
    default:
      return { signedIn: false };
  }
}
