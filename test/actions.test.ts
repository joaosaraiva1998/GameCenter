import { describe, expect, it } from 'vitest';
import { isAllowedAction, keepPickedManualGames } from '../src/main/actions';
import type { LibrarySnapshot } from '../src/shared/types';

const lib: LibrarySnapshot = {
  scannedAt: null,
  results: [
    {
      platform: 'gog',
      ok: true,
      games: [
        {
          id: 'gog:1',
          platform: 'gog',
          platformGameId: '1',
          title: 'Jogo',
          installed: true,
          installPath: 'C:\\Games\\Jogo',
          launch: { kind: 'exe', path: 'C:\\Games\\Jogo\\jogo.exe', cwd: 'C:\\Games\\Jogo', args: ['-x'] }
        }
      ]
    }
  ]
};

describe('isAllowedAction', () => {
  it('opens links only to known launchers', () => {
    expect(isAllowedAction({ kind: 'url', url: 'steam://rungameid/1' }, lib)).toBe(true);
    expect(isAllowedAction({ kind: 'url', url: 'https://store.steampowered.com' }, lib)).toBe(true);
    expect(isAllowedAction({ kind: 'url', url: 'file:///C:/Windows/System32/cmd.exe' }, lib)).toBe(false);
    expect(isAllowedAction({ kind: 'url', url: 'not a url' }, lib)).toBe(false);
  });

  it('runs only programs and folders found in the library', () => {
    expect(isAllowedAction(lib.results[0].games[0].launch, lib)).toBe(true);
    expect(isAllowedAction({ kind: 'folder', path: 'C:\\Games\\Jogo' }, lib)).toBe(true);
    expect(isAllowedAction({ kind: 'exe', path: 'C:\\Windows\\System32\\cmd.exe' }, lib)).toBe(false);
    expect(isAllowedAction({ kind: 'exe', path: 'C:\\Games\\Jogo\\jogo.exe', cwd: 'C:\\Games\\Jogo', args: ['/c', 'del'] }, lib)).toBe(false);
    expect(isAllowedAction({ kind: 'folder', path: 'C:\\Windows' }, lib)).toBe(false);
    expect(isAllowedAction({ kind: 'other' }, lib)).toBe(false);
    expect(isAllowedAction(null, lib)).toBe(false);
  });
});

describe('keepPickedManualGames', () => {
  it('keeps saved games and those picked in the file dialog, drops the rest', () => {
    const saved = [{ id: 'a', exePath: 'C:\\a.exe' }];
    const next = [...saved, { id: 'b', exePath: 'C:\\b.exe' }, { id: 'c', exePath: 'C:\\Windows\\System32\\cmd.exe' }];
    expect(keepPickedManualGames(next, saved, new Set(['C:\\b.exe'])).map((m) => m.id)).toEqual(['a', 'b']);
  });
});
