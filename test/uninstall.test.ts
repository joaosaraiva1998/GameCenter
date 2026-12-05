import { describe, expect, it } from 'vitest';
import { addUninstallActions, parseCommandLine } from '../src/main/uninstall';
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
});
