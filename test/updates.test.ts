import { describe, expect, it } from 'vitest';
import { parseAppManifest } from '../src/main/scanners/steam';
import { applyEpicVersions } from '../src/main/accounts/merge';
import { applyFilters, DEFAULT_FILTERS } from '../src/renderer/src/filters';
import { ScanResult } from '../src/shared/types';

const acf = (id: string, flags: number, build: string, target: string, toDl: number, dl: number) => `"AppState"
{
	"appid"		"${id}"
	"name"		"Game ${id}"
	"StateFlags"		"${flags}"
	"installdir"		"g${id}"
	"LastUpdated"		"1796234190"
	"buildid"		"${build}"
	"TargetBuildID"		"${target}"
	"BytesToDownload"		"${toDl}"
	"BytesDownloaded"		"${dl}"
}`;

describe('steam updates (values from a real PC)', () => {
  it('small pending update', () => {
    const g = parseAppManifest(acf('1203620', 6, '27063612', '27093864', 1527232, 0), 'D:\\SteamLibrary')!;
    expect(g.update).toMatchObject({ status: 'available', remainingBytes: 1527232, latestVersion: 'build 27093864' });
    expect(g.updateAction).toEqual({ kind: 'url', url: 'steam://nav/downloads' });
  });
  it('paused update', () => {
    const g = parseAppManifest(acf('2483190', 518, '24831005', '25104224', 2356287927, 0), 'D:\\SteamLibrary')!;
    expect(g.update?.status).toBe('paused');
    expect(g.update?.remainingBytes).toBe(2356287927);
  });
  it('up to date even with a stale download size', () => {
    const g = parseAppManifest(acf('1551360', 4, '21856128', '21856128', 148296117072, 148296117072), 'D:\\SteamLibrary')!;
    expect(g.update?.status).toBe('upToDate');
    expect(g.update?.remainingBytes).toBeUndefined();
    expect(g.update?.lastUpdated).toBe(new Date(1796234190 * 1000).toISOString());
  });
  it('TargetBuildID 0 means nothing pending', () => {
    expect(parseAppManifest(acf('489830', 4, '24914197', '0', 0, 0), 'D:\\x')!.update?.status).toBe('upToDate');
  });
  it('shows download progress', () => {
    const g = parseAppManifest(acf('1', 4 + 2 + 1048576, '1', '2', 1000, 250), 'D:\\x')!;
    expect(g.update).toMatchObject({ status: 'downloading', remainingBytes: 750, progress: 0.25 });
  });
});

describe('epic updates', () => {
  it('compares installed and latest builds', () => {
    const r: ScanResult = {
      platform: 'epic',
      ok: true,
      games: [
        { id: 'epic:Ginger', platform: 'epic', platformGameId: 'Ginger', title: 'Cyberpunk 2077', installed: true, update: { status: 'unknown', installedVersion: 'Build_A' } },
        { id: 'epic:Other', platform: 'epic', platformGameId: 'Other', title: 'Other', installed: true, update: { status: 'unknown', installedVersion: 'v1' } }
      ]
    };
    applyEpicVersions(r, new Map([['Ginger', 'Build_B'], ['Other', 'v1']]));
    expect(r.games[0].update).toMatchObject({ status: 'available', latestVersion: 'Build_B' });
    expect(r.games[1].update?.status).toBe('upToDate');
  });
});

describe('updates filter', () => {
  it('lists only installed games with a pending update', () => {
    const games = [
      parseAppManifest(acf('1', 6, '1', '2', 10, 0), 'D:\\x')!,
      parseAppManifest(acf('2', 4, '1', '1', 0, 0), 'D:\\x')!
    ];
    expect(applyFilters(games, { ...DEFAULT_FILTERS, status: 'updates' }, new Set(), new Set()).map((g) => g.platformGameId)).toEqual(['1']);
  });
});

import { updateLabel } from '../src/renderer/src/updates';
import { epicGameFromInstalled } from '../src/main/scanners/epic';

describe('update labels without data', () => {
  const g = (platform: string, status?: string) =>
    ({ id: 'x', platform, platformGameId: 'x', title: 'x', installed: true, update: status ? { status } : undefined }) as never;
  it('says which launcher updates the game instead of "unknown"', () => {
    expect(updateLabel(g('battlenet'))).toBe('Automáticas na Battle.net');
    expect(updateLabel(g('ea', 'unknown'))).toBe('Automáticas na EA app');
    expect(updateLabel(g('epic', 'unknown'))).toBe('Vê no launcher da Epic');
  });
  it('Epic installs from LauncherInstalled.dat keep their version, so it can be compared', () => {
    const e = epicGameFromInstalled({ AppName: 'Ginger', InstallLocation: 'C:\\Games\\Cyberpunk2077', AppVersion: '2.3.1' });
    expect(e.update?.installedVersion).toBe('2.3.1');
  });
});

import { installedBuild, latestFromVersions } from '../src/main/scanners/battlenet';

describe('Battle.net versions', () => {
  it('reads the installed build and compares with the version service', () => {
    const info = 'Branch!STRING:0|Active!DEC:1|Build Key!HEX:16|Version!STRING:0|Product!STRING:0\neu|1|abc|2.8.0.99920|d3\n';
    expect(installedBuild(info)).toEqual({ version: '2.8.0.99920', region: 'eu', product: 'd3' });
    const versions = 'Region!STRING:0|BuildConfig!HEX:16|BuildId!DEC:4|VersionsName!String:0\n## seqn = 1\nus|x|99920|2.8.0.99920\neu|y|99930|2.8.1.99930\n';
    expect(latestFromVersions(versions, 'eu')).toBe('2.8.1.99930');
    expect(latestFromVersions(versions, 'kr')).toBe('2.8.0.99920');
    // Diablo III leaves Product empty: use the scanner's code
    expect(installedBuild('Branch!STRING:0|Active!DEC:1|Version!STRING:0|Product!STRING:0\neu|1|2.8.0.99920|', 'D3')?.product).toBe('d3');
  });
});
