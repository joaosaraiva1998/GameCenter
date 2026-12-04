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
    expect(needsLookup(game(), { fetchedAt: now - 3600_000, ok: false, error: 'x' }, now)).toBe(false);
    expect(needsLookup(game(), { fetchedAt: now - 8 * 24 * 3600_000, ok: false, error: 'x' }, now)).toBe(true);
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

import { searchTerm } from '../src/main/metadata';
describe('store search term', () => {
  it('drops editions, test builds and taglines', () => {
    expect(searchTerm('Mortal Shell Tech Beta')).toBe('Mortal Shell');
    expect(searchTerm('Firestone – Idle Clicker Online RPG')).toBe('Firestone');
    expect(searchTerm('Keylocker | Turn Based Cyberpunk Action')).toBe('Keylocker');
    expect(searchTerm('Chivalry 2 - Public Testing')).toBe('Chivalry 2');
    expect(searchTerm('Trine 4: Definitive Edition')).toBe('Trine 4');
    expect(searchTerm('Styx: Shards of Darkness - Deluxe Edition')).toBe('Styx: Shards of Darkness');
    expect(searchTerm('Rustler - Grand Theft Horse')).toBe('Rustler');
  });
  it('matches the short name when the full one is not in the store', () => {
    expect(bestMatch('Firestone – Idle Clicker Online RPG', [{ id: 9, name: 'Firestone: Online Idle RPG' }, { id: 10, name: 'Firestone' }])).toBe(10);
  });
});
describe('old failures', () => {
  it('are retried right away', () => {
    expect(needsLookup({ id: 'e', platform: 'epic', platformGameId: 'e', title: 'E', installed: false }, { fetchedAt: Date.now(), ok: false })).toBe(true);
  });
});

import { pickWikiPage } from '../src/main/metadata';

describe('Wikipedia covers for games not on Steam', () => {
  const page = (index: number, title: string, desc: string, src = `https://upload.wikimedia.org/${index}.jpg`) => ({
    index,
    title,
    original: { source: src },
    pageprops: { 'wikibase-shortdesc': desc }
  });
  it('picks the article that is the game', () => {
    const pages = [page(2, 'Diablo III', '2012 video game'), page(1, 'Diablo (series)', 'Video game series'), page(3, 'Diablo IV', '2023 video game')];
    expect(pickWikiPage('Diablo III', pages)).toBe('https://upload.wikimedia.org/2.jpg');
    expect(pickWikiPage('Hytale', [page(1, 'Hytale', 'Upcoming video game')])).toBe('https://upload.wikimedia.org/1.jpg');
  });
  it('ignores other articles and SVG logos', () => {
    expect(pickWikiPage('Skate', [page(1, 'Skateboarding', 'Action sport')])).toBeUndefined();
    expect(pickWikiPage('Hytale', [page(1, 'Hytale', 'Video game', 'https://upload.wikimedia.org/logo.svg')])).toBeUndefined();
  });
  it('retries games that only failed on the Steam store', () => {
    const g = { id: 'battlenet:D3', platform: 'battlenet', platformGameId: 'D3', title: 'Diablo III', installed: true } as const;
    expect(needsLookup(g, { fetchedAt: Date.now(), ok: false, error: 'sem correspondência na loja Steam' })).toBe(true);
    expect(needsLookup(g, { fetchedAt: Date.now(), ok: false, error: 'sem correspondência na loja Steam', wikiTried: true })).toBe(true);
    expect(needsLookup(g, { fetchedAt: Date.now(), ok: false, error: 'sem correspondência na loja Steam', wikiTried: 2 })).toBe(false);
  });
});
