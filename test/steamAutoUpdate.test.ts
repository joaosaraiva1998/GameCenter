import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'gh-steam-'));
const apps = path.join(root, 'steamapps');
let steamUp = true;
const openExternal = vi.fn(async () => {
  steamUp = false; // steam://exit
});
const openPath = vi.fn(async () => '');

vi.mock('electron', () => ({ shell: { openExternal, openPath } }));
vi.mock('../src/main/util/exec', () => ({ run: vi.fn(async () => (steamUp ? 'steam.exe  1234 Console' : 'INFO: No tasks')) }));
vi.mock('../src/main/util/registry', () => ({ readRegValue: vi.fn(async () => root), readRegTree: vi.fn(async () => []) }));

const acf = (id: string, flags: number, behavior = 0) =>
  `"AppState"\n{\n\t"appid"\t\t"${id}"\n\t"StateFlags"\t\t"${flags}"\n\t"ScheduledAutoUpdate"\t\t"9999999999"\n\t"AutoUpdateBehavior"\t\t"${behavior}"\n}\n`;

beforeEach(() => {
  steamUp = true;
  openExternal.mockClear();
  openPath.mockClear();
  mkdirSync(apps, { recursive: true });
  writeFileSync(path.join(apps, 'libraryfolders.vdf'), `"libraryfolders" { "0" { "path" "${root.replace(/\\/g, '\\\\')}" } }`);
  writeFileSync(path.join(apps, 'appmanifest_2483190.acf'), acf('2483190', 518));
  writeFileSync(path.join(apps, 'appmanifest_3564740.acf'), acf('3564740', 518, 1));
  writeFileSync(path.join(apps, 'appmanifest_440.acf'), acf('440', 4));
});

const read = (id: string) => readFileSync(path.join(apps, `appmanifest_${id}.acf`), 'utf8');

describe('keepSteamGamesUpdated', () => {
  it('closes Steam, sets pending updates to high priority and starts Steam again', async () => {
    const { keepSteamGamesUpdated } = await import('../src/main/steamAutoUpdate');
    const r = await keepSteamGamesUpdated();
    expect(r).toEqual({ ok: true, changed: 2 });
    expect(openExternal).toHaveBeenCalledWith('steam://exit');
    expect(openPath).toHaveBeenCalledWith(path.join(root, 'steam.exe'));
    expect(read('2483190')).toContain('"AutoUpdateBehavior"\t\t"2"');
    expect(read('2483190')).toContain('"StateFlags"\t\t"6"');
    expect(read('440')).toBe(acf('440', 4)); // no pending update: untouched
  }, 20000);

  it('only touches the chosen game', async () => {
    const { keepSteamGamesUpdated } = await import('../src/main/steamAutoUpdate');
    const r = await keepSteamGamesUpdated(['3564740']);
    expect(r.changed).toBe(1);
    expect(read('3564740')).toContain('"AutoUpdateBehavior"\t\t"2"');
    expect(read('2483190')).toBe(acf('2483190', 518));
  }, 20000);

  it('does not restart Steam when there is nothing to do', async () => {
    const { keepSteamGamesUpdated } = await import('../src/main/steamAutoUpdate');
    const r = await keepSteamGamesUpdated(['440']);
    expect(r).toEqual({ ok: true, changed: 0 });
    expect(openExternal).not.toHaveBeenCalled();
  });
});
