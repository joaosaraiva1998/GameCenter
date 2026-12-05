import path from 'node:path';
import { Action, Game, ScanResult } from '../shared/types';
import type { RegKey } from './util/registry';

/** Splits a Windows command line from the registry ("C:\x\unins000.exe" /X, MsiExec.exe /X{…}) into program and arguments. */
export function parseCommandLine(cmd: string): { exe: string; args: string[] } | undefined {
  const s = cmd.trim();
  if (!s) return undefined;
  let exe: string;
  let rest: string;
  if (s.startsWith('"')) {
    const end = s.indexOf('"', 1);
    if (end < 0) return undefined;
    exe = s.slice(1, end);
    rest = s.slice(end + 1);
  } else {
    const m = s.match(/^(.+?\.exe)\b(.*)$/i);
    if (!m) return undefined;
    exe = m[1];
    rest = m[2];
  }
  const args = [...rest.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
  return { exe: exe.trim(), args };
}

const norm = (p: string) => path.normalize(p).replace(/[\\/]+$/, '').toLowerCase();
const normTitle = (t: string) => t.toLowerCase().replace(/[™®©:]/g, '').replace(/\s+/g, ' ').trim();

/** The Windows uninstall entry of a game: same install folder, or exactly the same name. */
export function findUninstallEntry(g: Game, entries: RegKey[]): RegKey | undefined {
  const dir = g.installPath ? norm(g.installPath) : undefined;
  const withCmd = entries.filter((k) => k.values['uninstallstring']);
  return (
    (dir && withCmd.find((k) => k.values['installlocation'] && norm(k.values['installlocation'].replace(/^"|"$/g, '')) === dir)) ||
    withCmd.find((k) => k.values['displayname'] && normTitle(k.values['displayname']) === normTitle(g.title))
  );
}

/**
 * How to uninstall each installed game: Steam and the Microsoft Store through their own
 * pages, Epic in its launcher, the rest with the uninstaller Windows has registered.
 */
export function addUninstallActions(results: ScanResult[], entries: RegKey[]): void {
  for (const r of results)
    for (const g of r.games) {
      if (!g.installed || g.uninstallAction) continue;
      let a: Action | undefined;
      if (g.platform === 'steam') a = { kind: 'url', url: `steam://uninstall/${g.platformGameId}` };
      else if (g.platform === 'xbox') a = { kind: 'url', url: 'ms-settings:appsfeatures' };
      else if (g.platform === 'epic') a = epicAction(g, 'uninstall') ?? g.install;
      else if (g.platform !== 'manual') {
        const e = findUninstallEntry(g, entries);
        const cmd = e && parseCommandLine(e.values['uninstallstring']);
        if (cmd) a = /^[a-z][\w.+-]*:\/\//i.test(cmd.exe) ? { kind: 'url', url: cmd.exe } : { kind: 'exe', path: cmd.exe, args: cmd.args };
      }
      if (a) g.uninstallAction = a;
    }
}

/** Epic's own link for a game with another action (the launcher asks before uninstalling). */
function epicAction(g: Game, action: 'uninstall' | 'verify'): Action | undefined {
  const base = g.install?.kind === 'url' ? g.install.url : undefined;
  if (!base || !/action=install/.test(base)) return undefined;
  return { kind: 'url', url: base.replace(/action=install(&silent=true)?/, `action=${action}`) };
}

/** Launcher that each platform verifies/repairs games in (the user picks the game there). */
const REPAIR_IN: Partial<Record<Game['platform'], Action>> = {
  ea: { kind: 'url', url: 'origin2://' },
  ubisoft: { kind: 'url', url: 'uplay://' },
  battlenet: { kind: 'url', url: 'battlenet://' },
  xbox: { kind: 'url', url: 'ms-settings:appsfeatures' }
};

/**
 * "Verificar ficheiros" for every platform: Steam and Epic check the game directly; GOG opens
 * the game in Galaxy; EA, Ubisoft, Battle.net and the Microsoft Store open where they repair it.
 */
export function addVerifyActions(results: ScanResult[]): void {
  for (const r of results)
    for (const g of r.games) {
      if (!g.installed || g.verifyAction) continue;
      if (g.platform === 'epic') g.verifyAction = epicAction(g, 'verify');
      else if (g.platform === 'gog') g.verifyAction = g.install ?? { kind: 'url', url: `goggalaxy://openGameView/${g.platformGameId}` };
      else g.verifyAction = REPAIR_IN[g.platform];
    }
}
