import { describe, expect, it } from 'vitest';
import { ALL_HOME_ROWS, homeRows, moveHomeRow, orderedHomeRows } from '../src/renderer/src/homeRows';

describe('Início rows', () => {
  it('has installed and not installed rows for every platform', () => {
    expect(ALL_HOME_ROWS.map((r) => r.id)).toEqual(expect.arrayContaining(['steam:installed', 'steam:notInstalled', 'xbox:installed', 'manual:notInstalled']));
  });
  it('orders by the saved order and puts unknown rows after', () => {
    const ids = orderedHomeRows(['epic:installed', 'favorites']).map((r) => r.id);
    expect(ids.slice(0, 3)).toEqual(['epic:installed', 'favorites', 'mostPlayed']);
    expect(ids).toHaveLength(ALL_HOME_ROWS.length);
  });
  it('moves rows up and down and stays inside the list', () => {
    expect(moveHomeRow(undefined, 'mostPlayed', -1).slice(0, 2)).toEqual(['mostPlayed', 'favorites']);
    expect(moveHomeRow(undefined, 'favorites', -1)[0]).toBe('favorites');
    const last = ALL_HOME_ROWS.at(-1)!.id;
    expect(moveHomeRow(undefined, last, 1).at(-1)).toBe(last);
  });
  it('leaves out hidden rows', () => {
    expect(homeRows(['favorites']).some((r) => r.id === 'favorites')).toBe(false);
  });
});
