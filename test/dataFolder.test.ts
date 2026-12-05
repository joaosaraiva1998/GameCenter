import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pickDataFolder } from '../src/main/dataFolder';

function setup(gc?: number, gh?: number) {
  const root = mkdtempSync(path.join(tmpdir(), 'gh-data-'));
  const make = (name: string, t?: number) => {
    const d = path.join(root, name);
    mkdirSync(d);
    if (t !== undefined) {
      writeFileSync(path.join(d, 'settings.json'), '{}');
      utimesSync(path.join(d, 'settings.json'), t, t);
    }
    return d;
  };
  return { root, gc: make('Game Center', gc), gh: make('Game Hub', gh) };
}

describe('pickDataFolder', () => {
  it('keeps the old Game Center folder when it has the newest data', () => {
    const f = setup(2000, 1000);
    expect(pickDataFolder(f.root, f.gh).dir).toBe(f.gc);
  });
  it('stays in Game Hub when that was used last', () => {
    const f = setup(1000, 2000);
    expect(pickDataFolder(f.root, f.gh).dir).toBe(f.gh);
  });
  it('uses Game Hub on a new PC', () => {
    const f = setup(undefined, undefined);
    expect(pickDataFolder(f.root, f.gh).dir).toBe(f.gh);
  });
});
