import { describe, expect, it } from 'vitest';
import { parseVdf, child, str } from '../src/main/util/vdf';
import { parseRegOutput, directChildren } from '../src/main/util/registry';
import { libraryPaths, parseAppManifest, mostRecentSteamId, parseLastPlayed, prepareAutoUpdate } from '../src/main/scanners/steam';
import { parseEpicManifest, parseCatCache, epicGameFromCatalog, pickGameExe, parseLauncherInstalled, epicGameFromInstalled, titleFromFolder, pickBaseInstalls } from '../src/main/scanners/epic';
import { gogFromGalaxyRows, gogFromRegistry } from '../src/main/scanners/gog';
import { ubisoftGames } from '../src/main/scanners/ubisoft';
import { contentIds, isEaGame } from '../src/main/scanners/ea';
import { battlenetGames } from '../src/main/scanners/battlenet';
import { xboxGame } from '../src/main/scanners/xbox';

const LIBRARY_FOLDERS = `"libraryfolders"
{
	"0"
	{
		"path"		"C:\\\\Program Files (x86)\\\\Steam"
		"apps" { "228980" "1" }
	}
	"1"
	{
		"path"		"D:\\\\SteamLibrary"
	}
}`;

const ACF = `"AppState"
{
	"appid"		"570"
	"Universe"		"1"
	"name"		"Dota 2"
	"StateFlags"		"4"
	"installdir"		"dota 2 beta"
	"SizeOnDisk"		"40000000000"
}`;

describe('vdf', () => {
  it('parses nested keys case-insensitively and unescapes', () => {
    const v = parseVdf(LIBRARY_FOLDERS);
    expect(str(child(child(v, 'LibraryFolders'), '1'), 'path')).toBe('D:\\SteamLibrary');
  });
  it('ignores comments', () => {
    expect(parseVdf('// hi\n"a" { "b" "c" }')).toEqual({ a: { b: 'c' } });
  });
});

describe('steam', () => {
  it('lists library folders', () => {
    const libs = libraryPaths(LIBRARY_FOLDERS, 'C:\\Program Files (x86)\\Steam');
    expect(libs).toContain('D:\\SteamLibrary');
    expect(libs.length).toBe(2);
  });
  it('reads app manifests', () => {
    const g = parseAppManifest(ACF, 'D:\\SteamLibrary')!;
    expect(g.title).toBe('Dota 2');
    expect(g.installed).toBe(true);
    expect(g.sizeBytes).toBe(40000000000);
    expect(g.launch).toEqual({ kind: 'url', url: 'steam://rungameid/570' });
  });
  it('marks partially downloaded apps as not installed', () => {
    expect(parseAppManifest(ACF.replace('"StateFlags"\t\t"4"', '"StateFlags"\t\t"1026"'), 'X')!.installed).toBe(false);
  });
  it('skips redistributables', () => {
    expect(parseAppManifest(ACF.replace('"570"', '"228980"'), 'X')).toBeNull();
  });
  it('finds the most recent account', () => {
    const vdf = `"users" { "765611980000001" { "MostRecent" "0" } "765611980000002" { "MostRecent" "1" } }`;
    expect(mostRecentSteamId(vdf)).toBe('765611980000002');
    const noFlag = `"users" { "765611980000001" { "Timestamp" "100" } "765611980000002" { "Timestamp" "900" } }`;
    expect(mostRecentSteamId(noFlag)).toBe('765611980000002');
  });
});

describe('steam auto update', () => {
  it('makes Steam download a pending update right away', () => {
    const acf = '"AppState"\n{\n\t"StateFlags"\t\t"518"\n\t"ScheduledAutoUpdate"\t\t"1796434931"\n\t"AutoUpdateBehavior"\t\t"0"\n}';
    const out = prepareAutoUpdate(acf, 1796000000)!;
    expect(out).toContain('"StateFlags"\t\t"6"');
    expect(out).toContain('"ScheduledAutoUpdate"\t\t"1795999940"');
    expect(out).toContain('"AutoUpdateBehavior"\t\t"2"');
    expect(prepareAutoUpdate(out, 1796000000)).toBeNull();
    expect(prepareAutoUpdate('"AppState" { "StateFlags" "4" "AutoUpdateBehavior" "0" }')).toBeNull();
  });
});

describe('steam last played', () => {
  it('reads LastPlayed from localconfig.vdf', () => {
    const vdf = `"UserLocalConfigStore" { "Software" { "Valve" { "Steam" { "apps" {
      "1203220" { "LastPlayed" "1796338963" "Playtime" "120" }
      "440" { "Playtime" "3" }
    } } } } }`;
    const m = parseLastPlayed(vdf);
    expect(m.get('1203220')).toBe(1796338963);
    expect(m.has('440')).toBe(false);
  });
});

describe('registry', () => {
  const out = [
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs',
    '',
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs\\5059',
    '    InstallDir    REG_SZ    C:/Program Files (x86)/Ubisoft/Ubisoft Game Launcher/games/Far Cry 5/',
    '    Size    REG_DWORD    0x1f',
    '',
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs\\5059\\Sub',
    '    (Default)    REG_SZ    x',
    ''
  ].join('\r\n');
  it('parses values and keeps direct children only', () => {
    const keys = parseRegOutput(out);
    expect(keys[1].values['size']).toBe('31');
    expect(keys[2].values['']).toBe('x');
    const kids = directChildren(keys, 'HKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs');
    expect(kids.map((k) => k.name)).toEqual(['5059']);
    const games = ubisoftGames(kids, []);
    expect(games[0].title).toBe('Far Cry 5');
    expect(games[0].launch).toEqual({ kind: 'url', url: 'uplay://launch/5059/0' });
  });
});

describe('epic', () => {
  it('parses an install manifest and skips DLC', () => {
    const m = {
      DisplayName: 'Fortnite',
      AppName: 'Fortnite',
      MainGameAppName: 'Fortnite',
      CatalogNamespace: 'fn',
      CatalogItemId: 'abc',
      InstallLocation: 'C:\\Epic\\Fortnite'
    };
    const g = parseEpicManifest(JSON.stringify(m))!;
    expect(g.installed).toBe(true);
    expect(g.launch).toEqual({
      kind: 'url',
      url: 'com.epicgames.launcher://apps/fn%3Aabc%3AFortnite?action=launch&silent=true'
    });
    expect(parseEpicManifest(JSON.stringify({ ...m, AppName: 'DLC1' }))).toBeNull();
  });
  it('falls back to the game exe when the launcher link is broken', () => {
    const g = parseEpicManifest(JSON.stringify({
      DisplayName: 'Cyberpunk 2077', AppName: 'Ginger', MainGameAppName: 'Ginger',
      InstallLocation: 'C:\\Games\\Cyberpunk 2077', LaunchExecutable: 'REDprelauncher.exe'
    }))!;
    expect(g.launchFallback).toMatchObject({ kind: 'exe' });
    expect((g.launchFallback as { path: string }).path).toContain('REDprelauncher.exe');
  });
  it('finds the real game exe behind a pre-launcher', () => {
    const exe = pickGameExe('Cyberpunk 2077', [
      { dir: 'D:/G/bin/x64', files: ['Cyberpunk2077.exe', 'CrashReporter.exe', 'version.dll'] },
      { dir: 'D:/G', files: ['REDprelauncher.exe'] }
    ]);
    expect(exe?.replace(/\\/g, '/')).toBe('D:/G/bin/x64/Cyberpunk2077.exe');
    expect(pickGameExe('Alan Wake 2', [{ dir: 'D:/A', files: ['AlanWake2.exe'] }])?.replace(/\\/g, '/')).toBe('D:/A/AlanWake2.exe');
    expect(pickGameExe('X', [{ dir: 'D:/X', files: ['Launcher.exe'] }])).toBeUndefined();
  });
  it('reads installs from LauncherInstalled.dat', () => {
    const dat = JSON.stringify({
      InstallationList: [
        { InstallLocation: 'D:\\Epic Games\\Cyberpunk2077', AppName: 'Ginger', AppVersion: '1' },
        { InstallLocation: 'C:\\UE', AppName: 'UE_5.3' }
      ]
    });
    expect(parseLauncherInstalled(dat)).toEqual([{ InstallLocation: 'D:\\Epic Games\\Cyberpunk2077', AppName: 'Ginger', AppVersion: '1' }]);
    expect(parseLauncherInstalled('not json')).toEqual([]);
  });
  it('builds a game from LauncherInstalled.dat when the catalog is missing', () => {
    const g = epicGameFromInstalled({
      AppName: 'Ginger', InstallLocation: 'D:\\Epic Games\\Cyberpunk2077',
      NamespaceId: '77f2b98e2cef40c8a7437518bf420e47', ItemId: '5beededaad9743df90e8f07d92df153f'
    });
    expect(g).toMatchObject({ id: 'epic:Ginger', title: 'Cyberpunk 2077', installed: true, titleGuessed: true });
    expect(g.launch).toEqual({
      kind: 'url',
      url: 'com.epicgames.launcher://apps/77f2b98e2cef40c8a7437518bf420e47%3A5beededaad9743df90e8f07d92df153f%3AGinger?action=launch&silent=true'
    });
    expect(titleFromFolder('C:/Games/AlanWake2/')).toBe('Alan Wake 2');
  });
  it('keeps the base game when add-ons share its folder', () => {
    const dir = 'D:\\Epic Games\\Cyberpunk2077';
    const list = [
      { AppName: '02855a2f4c044aa1a813b19f8c447fe1', InstallLocation: dir },
      { AppName: 'c7250f76', InstallLocation: dir + '\\' },
      { AppName: 'Ginger', InstallLocation: dir },
      { AppName: 'Other', InstallLocation: 'D:\\X' }
    ];
    expect(pickBaseInstalls(list, (a) => a === 'Ginger').map((e) => e.AppName)).toEqual(['Ginger', 'Other']);
    expect(pickBaseInstalls(list, () => false).map((e) => e.AppName)).toEqual(['Ginger', 'Other']);
  });
  it('skips bonus content listed as a game', () => {
    const base = { id: 'x', namespace: 'n', categories: [{ path: 'games' }], releaseInfo: [{ appId: 'A' }] };
    expect(epicGameFromCatalog({ ...base, title: 'Cyberpunk 2077 Bonus Content' })).toBeNull();
    expect(epicGameFromCatalog({ ...base, title: 'Cyberpunk 2077' })).not.toBeNull();
  });
  it('decodes the catalog cache', () => {
    const items = [
      {
        id: 'i1', namespace: 'n1', title: 'Jogo A',
        categories: [{ path: 'games' }, { path: 'applications' }],
        keyImages: [{ type: 'DieselGameBoxTall', url: 'https://x/a.jpg' }],
        releaseInfo: [{ appId: 'AppA', platform: ['Windows'] }]
      },
      { id: 'i2', namespace: 'n1', title: 'DLC', categories: [{ path: 'addons' }], mainGameItem: {}, releaseInfo: [{ appId: 'D' }] }
    ];
    const games = parseCatCache(Buffer.from(JSON.stringify(items)).toString('base64'));
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ title: 'Jogo A', installed: false, coverUrl: 'https://x/a.jpg' });
  });
});

describe('gog', () => {
  it('builds owned games from Galaxy rows', () => {
    const games = gogFromGalaxyRows(
      [
        { releaseKey: 'gog_1', type: 'title', value: '{"title":"The Witcher 3"}' },
        { releaseKey: 'gog_1', type: 'originalImages', value: '{"verticalCover":"https://c/w3.jpg"}' },
        { releaseKey: 'gog_2', type: 'title', value: '{"title":"Some DLC"}' },
        { releaseKey: 'steam_9', type: 'title', value: '{"title":"Not GOG"}' }
      ],
      new Set(['gog_2'])
    );
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ platformGameId: '1', title: 'The Witcher 3', coverUrl: 'https://c/w3.jpg' });
  });
  it('reads installed games from registry', () => {
    const g = gogFromRegistry({
      path: 'x\\1207', name: '1207',
      values: { gameid: '1207', gamename: 'Gwent', path: 'C:\\GOG\\Gwent', exe: 'C:\\GOG\\Gwent\\gwent.exe' }
    })!;
    expect(g.launch).toMatchObject({ kind: 'exe', path: 'C:\\GOG\\Gwent\\gwent.exe' });
  });
});

describe('ea / battle.net / xbox', () => {
  it('extracts EA content ids', () => {
    expect(contentIds('<x><contentIDs><contentID>1001</contentID><contentID> 1002 </contentID></contentIDs></x>')).toEqual(['1001', '1002']);
    expect(isEaGame({ path: '', name: 'x', values: { publisher: 'Electronic Arts', displayname: 'EA app', installlocation: 'C:\\' } })).toBe(false);
  });
  it('maps Blizzard games to product codes', () => {
    const games = battlenetGames([
      { path: '', name: 'Diablo IV', values: { publisher: 'Blizzard Entertainment', displayname: 'Diablo IV', uninstallstring: '"C:\\ProgramData\\Battle.net\\Agent\\Blizzard Uninstaller.exe" --lang=enUS --uid=fenris', installlocation: 'C:\\Games\\Diablo IV' } },
      { path: '', name: 'Battle.net', values: { publisher: 'Blizzard Entertainment', displayname: 'Battle.net', uninstallstring: 'Battle.net' } }
    ]);
    expect(games).toHaveLength(1);
    expect(games[0].launch).toEqual({ kind: 'url', url: 'battlenet://Fen' });
  });
  it('builds Xbox launch commands', () => {
    const g = xboxGame({ name: 'Forza', pfn: 'Microsoft.Forza_8wekyb3d8bbwe', appId: 'Game', loc: 'C:\\XboxGames\\Forza\\Content' });
    expect(g.launch).toEqual({ kind: 'exe', path: 'explorer.exe', args: ['shell:AppsFolder\\Microsoft.Forza_8wekyb3d8bbwe!Game'] });
  });
});
