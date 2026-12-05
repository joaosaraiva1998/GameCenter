import { describe, expect, it } from 'vitest';
import { addUninstallActions, addVerifyActions, parseCommandLine } from '../src/main/uninstall';
import type { ScanResult } from '../src/shared/types';

describe('uninstall', () => {
  it('reads uninstall command lines from the registry', () => {
    expect(parseCommandLine('"C:\\Games\\X\\unins000.exe" /SILENT')).toEqual({ exe: 'C:\\Games\\X\\unins000.exe', args: ['/SILENT'] });
    expect(parseCommandLine('MsiExec.exe /X{1234-ABCD}')).toEqual({ exe: 'MsiExec.exe', args: ['/X{1234-ABCD}'] });
    expect(parseCommandLine('"C:\\Program Files (x86)\\Ubisoft\\upc.exe" uplay://uninstall/635')).toEqual({
      exe: 'C:\\Program Files (x86)\\Ubisoft\\upc.exe',
      args: ['uplay://uninstall/635']
    });
    expect(parseCommandLine('')).toBeUndefined();
  });

  it('gives each installed game the right way to uninstall it', () => {
    const results: ScanResult[] = [
      { platform: 'steam', ok: true, games: [{ id: 'steam:1', platform: 'steam', platformGameId: '1', title: 'A', installed: true }] },
      {
        platform: 'gog',
        ok: true,
        games: [
          { id: 'gog:2', platform: 'gog', platformGameId: '2', title: 'B', installed: true, installPath: 'C:\\GOG\\B' },
          { id: 'gog:3', platform: 'gog', platformGameId: '3', title: 'C', installed: false }
        ]
      },
      { platform: 'manual', ok: true, games: [{ id: 'manual:4', platform: 'manual', platformGameId: '4', title: 'D', installed: true }] }
    ];
    const entries = [{ path: 'x', name: 'x', values: { installlocation: 'C:\\GOG\\B\\', uninstallstring: '"C:\\GOG\\B\\unins000.exe"', displayname: 'B' } }];
    addUninstallActions(results, entries);
    expect(results[0].games[0].uninstallAction).toEqual({ kind: 'url', url: 'steam://uninstall/1' });
    expect(results[1].games[0].uninstallAction).toEqual({ kind: 'exe', path: 'C:\\GOG\\B\\unins000.exe', args: [] });
    expect(results[1].games[1].uninstallAction).toBeUndefined();
    expect(results[2].games[0].uninstallAction).toBeUndefined();
  });

  it("uses Epic's own uninstall link", () => {
    const install = { kind: 'url' as const, url: 'com.epicgames.launcher://apps/ns%3Aitem%3AApp?action=install&silent=true' };
    const results: ScanResult[] = [
      { platform: 'epic', ok: true, games: [{ id: 'epic:App', platform: 'epic', platformGameId: 'App', title: 'E', installed: true, install }] }
    ];
    addUninstallActions(results, []);
    expect(results[0].games[0].uninstallAction).toEqual({ kind: 'url', url: 'com.epicgames.launcher://apps/ns%3Aitem%3AApp?action=uninstall' });
  });

  it('gives installed games of every platform a way to verify files', () => {
    const epicInstall = { kind: 'url' as const, url: 'com.epicgames.launcher://apps/ns%3Aitem%3AApp?action=install&silent=true' };
    const game = (platform: ScanResult['platform'], o = {}) => ({ id: `${platform}:1`, platform, platformGameId: '1', title: 'X', installed: true, ...o });
    const results: ScanResult[] = (['epic', 'gog', 'ea', 'ubisoft', 'battlenet', 'xbox', 'manual'] as const).map((p) => ({
      platform: p,
      ok: true,
      games: [game(p, p === 'epic' ? { install: epicInstall } : {}), game(p, { id: `${p}:2`, installed: false })]
    }));
    results.push({ platform: 'steam', ok: true, games: [game('steam', { verifyAction: { kind: 'url', url: 'steam://validate/1' } })] });
    addVerifyActions(results);
    const v = (p: string) => results.find((r) => r.platform === p)!.games[0].verifyAction;
    expect(v('epic')).toEqual({ kind: 'url', url: 'com.epicgames.launcher://apps/ns%3Aitem%3AApp?action=verify' });
    expect(v('gog')).toEqual({ kind: 'url', url: 'goggalaxy://openGameView/1' });
    expect(v('ea')).toEqual({ kind: 'url', url: 'origin2://' });
    expect(v('ubisoft')).toEqual({ kind: 'url', url: 'uplay://' });
    expect(v('battlenet')).toEqual({ kind: 'url', url: 'battlenet://' });
    expect(v('xbox')).toEqual({ kind: 'url', url: 'ms-settings:appsfeatures' });
    expect(v('manual')).toBeUndefined();
    expect(v('steam')).toEqual({ kind: 'url', url: 'steam://validate/1' }); // kept
    expect(results.every((r) => r.games.filter((g) => !g.installed).every((g) => !g.verifyAction))).toBe(true);
  });
});
