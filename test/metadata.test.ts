import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { applyMeta, bestMatch, needsLookup, normalizeTitle } from '../src/main/metadata';
import { findSteamArt } from '../src/main/steamArt';
import { applyFilters, DEFAULT_FILTERS, genreCounts } from '../src/renderer/src/filters';
import { Game } from '../src/shared/types';

const game = (o: Partial<Game> = {}): Game => ({ id: 'epic:x', platform: 'epic', platformGameId: 'x', title: 'X', installed: true, ...o });

describe('store matching', () => {
  it('normalizes titles', () => {
    expect(normalizeTitle('HELLDIVERS™ 2')).toBe('helldivers 2');
    expect(normalizeTitle('The Witcher 3: Wild Hunt - Game of the Year Edition')).toBe('the witcher 3 wild hunt');
  });
  it('picks the same game, not a lookalike', () => {
    const items = [
      { id: 1, name: 'Cyberpunk 2077: Phantom Liberty' },
      { id: 2, name: 'Cyberpunk 2077' }
    ];
    expect(bestMatch('Cyberpunk 2077', items)).toBe(2);
    expect(bestMatch('Alan Wake', [{ id: 3, name: 'Alan Wake 2' }])).toBeUndefined();
    expect(bestMatch('Control Ultimate Edition', [{ id: 4, name: 'Control' }])).toBe(4);
  });
  it('retries failed lookups after a week', () => {
    const now = Date.now();
    expect(needsLookup(game(), undefined, now)).toBe(true);
    expect(needsLookup(game(), { fetchedAt: now - 3600_000, ok: false }, now)).toBe(false);
    expect(needsLookup(game(), { fetchedAt: now - 8 * 24 * 3600_000, ok: false }, now)).toBe(true);
  });
});

describe('applying metadata', () => {
  it('adds genres and puts the store cover before the wide header', () => {
    const g = applyMeta(game({ coverUrl: 'https://epic/cover.jpg' }), {
      genres: ['Ação', 'RPG'], cover: 'https://steam/capsule.jpg', header: 'https://steam/header.jpg', fetchedAt: 0, ok: true
    });
    expect(g.genres).toEqual(['Ação', 'RPG']);
    expect(g.coverUrl).toBe('https://epic/cover.jpg');
    expect(g.coverFallbacks).toEqual(['https://steam/capsule.jpg', 'https://steam/header.jpg']);
  });
  it('fills a missing cover', () => {
    const g = applyMeta(game(), { cover: 'https://steam/capsule.jpg', fetchedAt: 0, ok: true });
    expect(g.coverUrl).toBe('https://steam/capsule.jpg');
  });
});

describe('steam local artwork', () => {
  it('finds covers in the new hashed folders and the old flat layout', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'lc-'));
    mkdirSync(path.join(dir, '2483190', '711e3980'), { recursive: true });
    writeFileSync(path.join(dir, '2483190', '711e3980', 'library_capsule.jpg'), 'x');
    writeFileSync(path.join(dir, '570_library_600x900.jpg'), 'x');
    expect(await findSteamArt('2483190', 'capsule', dir)).toBe(path.join(dir, '2483190', '711e3980', 'library_capsule.jpg'));
    expect(await findSteamArt('570', 'capsule', dir)).toBe(path.join(dir, '570_library_600x900.jpg'));
    expect(await findSteamArt('570', 'hero', dir)).toBeUndefined();
  });
});

describe('genre filter', () => {
  it('matches any selected genre and counts genres', () => {
    const games = [game({ id: 'a', title: 'A', genres: ['Ação', 'RPG'] }), game({ id: 'b', title: 'B', genres: ['Aventura'] }), game({ id: 'c', title: 'C' })];
    expect(applyFilters(games, { ...DEFAULT_FILTERS, genres: ['RPG', 'Aventura'] }, new Set(), new Set()).map((g) => g.id)).toEqual(['a', 'b']);
    expect(genreCounts(games)[0]).toEqual(['Ação', 1]);
  });
});
