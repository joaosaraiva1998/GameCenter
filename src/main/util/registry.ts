import { run } from './exec';

export interface RegKey {
  path: string;
  /** Last path segment */
  name: string;
  values: Record<string, string>;
}

/**
 * Parses `reg query <key> /s` output into keys with their values.
 * Value names are lower-cased; "(Default)" becomes "".
 */
export function parseRegOutput(out: string): RegKey[] {
  const keys: RegKey[] = [];
  let cur: RegKey | null = null;
  for (const raw of out.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    if (/^HKEY_/i.test(raw)) {
      const path = raw.trim();
      cur = { path, name: path.split('\\').pop() ?? path, values: {} };
      keys.push(cur);
      continue;
    }
    const m = raw.match(/^\s{4}(.*?)\s{4}(REG_[A-Z_]+)(?:\s{4}(.*))?$/);
    if (m && cur) {
      const name = m[1] === '(Default)' || m[1] === '(Predefinido)' || m[1] === '(Padrão)' ? '' : m[1];
      let val = m[3] ?? '';
      if (m[2] === 'REG_DWORD' || m[2] === 'REG_QWORD') val = String(parseInt(val, 16));
      cur.values[name.toLowerCase()] = val;
    }
  }
  return keys;
}

/** Recursively reads a registry key. Returns [] if the key does not exist. */
export async function readRegTree(key: string): Promise<RegKey[]> {
  if (process.platform !== 'win32') return [];
  try {
    return parseRegOutput(await run('reg.exe', ['query', key, '/s']));
  } catch {
    return [];
  }
}

export async function readRegValue(key: string, value: string): Promise<string | undefined> {
  if (process.platform !== 'win32') return undefined;
  try {
    const keys = parseRegOutput(await run('reg.exe', ['query', key, '/v', value]));
    return keys[0]?.values[value.toLowerCase()];
  } catch {
    return undefined;
  }
}

/** Direct children of `root` with their values (subkeys deeper down are dropped). */
export function directChildren(keys: RegKey[], root: string): RegKey[] {
  const prefix = root.toLowerCase().replace(/\\+$/, '') + '\\';
  return keys.filter((k) => {
    const p = k.path.toLowerCase();
    return p.startsWith(prefix) && !p.slice(prefix.length).includes('\\');
  });
}

const UNINSTALL_ROOTS = [
  'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall'
];

let uninstallCache: Promise<RegKey[]> | null = null;

/** All "Programs and Features" entries (cached per scan). */
export function readUninstallEntries(): Promise<RegKey[]> {
  if (!uninstallCache) {
    uninstallCache = Promise.all(
      UNINSTALL_ROOTS.map(async (r) => directChildren(await readRegTree(r), r))
    ).then((a) => a.flat());
  }
  return uninstallCache;
}

export function resetRegistryCache(): void {
  uninstallCache = null;
}
