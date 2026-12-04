import { describe, expect, it } from 'vitest';
import { exeFromIcon, otherGameFromEntry } from '../src/main/scanners/other';

describe('outros launchers', () => {
  it('finds Hytale from its uninstall entry', () => {
    const g = otherGameFromEntry({
      name: 'Hytale',
      path: 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Hytale',
      values: { displayname: 'Hytale Launcher', displayicon: '"C:\\Users\\x\\AppData\\Local\\Hytale\\Hytale Launcher.exe",0', installlocation: 'C:\\Users\\x\\AppData\\Local\\Hytale' }
    })!;
    expect(g).toMatchObject({ id: 'other:hytale', platform: 'other', title: 'Hytale', installed: true });
    expect(g.launch).toEqual({ kind: 'exe', path: 'C:\\Users\\x\\AppData\\Local\\Hytale\\Hytale Launcher.exe' });
  });
  it('ignores other programs', () => {
    expect(otherGameFromEntry({ name: 'x', path: 'x', values: { displayname: '7-Zip' } })).toBeNull();
    expect(exeFromIcon('C:\\a\\b.exe,0')).toBe('C:\\a\\b.exe');
  });
});
