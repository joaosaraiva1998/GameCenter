import { describe, expect, it } from 'vitest';
import { applyFilters, activeFilterCount, DEFAULT_FILTERS, pickFeatured } from '../src/renderer/src/filters';
import { Game } from '../src/shared/types';

const g = (id: string, over: Partial<Game> = {}): Game => ({
  id, platform: 'steam', platformGameId: id, title: id, installed: true, ...over
});

const games = [
  g('Árvore', { playtimeMinutes: 0, sizeBytes: 5e9 }),
  g('Beta', { playtimeMinutes: 120, sizeBytes: 30e9, platform: 'epic' }),
  g('Gama', { playtimeMinutes: 4000, installed: false, platform: 'gog' }),
  g('Delta', { sizeBytes: 80e9 })
];
const none = new Set<string>();

describe('filters', () => {
  it('searches ignoring accents and case', () => {
    expect(applyFilters(games, { ...DEFAULT_FILTERS, query: 'arv' }, none, none).map((x) => x.id)).toEqual(['Árvore']);
  });
  it('filters by several platforms', () => {
    const r = applyFilters(games, { ...DEFAULT_FILTERS, platforms: ['epic', 'gog'] }, none, none);
    expect(r.map((x) => x.id)).toEqual(['Beta', 'Gama']);
  });
  it('filters by playtime and size', () => {
    expect(applyFilters(games, { ...DEFAULT_FILTERS, playtime: 'never' }, none, none).map((x) => x.id)).toEqual(['Árvore', 'Delta']);
    expect(applyFilters(games, { ...DEFAULT_FILTERS, playtime: 'gt50' }, none, none).map((x) => x.id)).toEqual(['Gama']);
    expect(applyFilters(games, { ...DEFAULT_FILTERS, size: '10to50' }, none, none).map((x) => x.id)).toEqual(['Beta']);
  });
  it('handles favourites, hidden and sorting', () => {
    const fav = new Set(['Delta']);
    const hid = new Set(['Beta']);
    expect(applyFilters(games, { ...DEFAULT_FILTERS, status: 'favorites' }, fav, hid).map((x) => x.id)).toEqual(['Delta']);
    expect(applyFilters(games, { ...DEFAULT_FILTERS, status: 'hidden' }, fav, hid).map((x) => x.id)).toEqual(['Beta']);
    expect(applyFilters(games, { ...DEFAULT_FILTERS, sort: 'size' }, none, none)[0].id).toBe('Delta');
    expect(applyFilters(games, { ...DEFAULT_FILTERS, sort: 'za' }, none, hid).map((x) => x.id)).toEqual(['Gama', 'Delta', 'Árvore']);
  });
  it('counts active filters and picks a featured game', () => {
    expect(activeFilterCount({ ...DEFAULT_FILTERS, platforms: ['steam'], size: 'gt50', sort: 'za' })).toBe(2);
    expect(pickFeatured(games, new Set(['Árvore']))?.id).toBe('Árvore');
    expect(pickFeatured(games, none)?.id).toBe('Beta');
  });
});
