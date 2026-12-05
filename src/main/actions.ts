import { Action, Game, LibrarySnapshot } from '../shared/types';

/** Links to launchers and stores the app may open. */
export const ALLOWED_PROTOCOLS = [
  'steam:',
  'com.epicgames.launcher:',
  'goggalaxy:',
  'uplay:',
  'origin2:',
  'battlenet:',
  'ms-windows-store:',
  'ms-settings:',
  'https:'
];

const same = (a: Action, b: Action | undefined): boolean => {
  if (!b || a.kind !== b.kind) return false;
  if (a.kind === 'url' || b.kind === 'url') return false;
  if (a.path !== b.path) return false;
  if (a.kind === 'folder' || b.kind === 'folder') return true;
  return (a.cwd ?? '') === (b.cwd ?? '') && JSON.stringify(a.args ?? []) === JSON.stringify(b.args ?? []);
};

const gameActions = (g: Game): (Action | undefined)[] => [
  g.launch,
  g.launchFallback,
  g.install,
  g.updateAction,
  g.verifyAction,
  g.uninstallAction,
  g.installPath ? { kind: 'folder', path: g.installPath } : undefined
];

/**
 * Whether the window may run this action. Links only go to known launchers. Programs and
 * folders must be ones the scanners found (or the user added), so a page that somehow got
 * into the window can't start anything else on the PC.
 */
export function isAllowedAction(a: unknown, lib: LibrarySnapshot): a is Action {
  if (!a || typeof a !== 'object') return false;
  const act = a as Action;
  if (act.kind === 'url') {
    if (typeof act.url !== 'string') return false;
    try {
      return ALLOWED_PROTOCOLS.includes(new URL(act.url).protocol);
    } catch {
      return false;
    }
  }
  if (act.kind !== 'exe' && act.kind !== 'folder') return false;
  if (typeof act.path !== 'string') return false;
  return lib.results.some((r) => r.games.some((g) => gameActions(g).some((b) => same(act, b))));
}

/**
 * Keeps only the manual games whose program the user picked in the file dialog (or that were
 * already saved), so settings sent from the window can't add a program behind the user's back.
 */
export function keepPickedManualGames<T extends { exePath: string }>(next: T[], saved: T[], picked: Set<string>): T[] {
  const known = new Set([...saved.map((m) => m.exePath), ...picked]);
  return next.filter((m) => typeof m.exePath === 'string' && known.has(m.exePath));
}
