import { describe, expect, it } from 'vitest';
import { KNOWN_GENRES, normalizeGenres } from '../src/shared/genres';
import { genresFrom, needsLookup } from '../src/main/metadata';
import { EN } from '../src/shared/i18n.en';
import { Game } from '../src/shared/types';

describe('genres', () => {
  it('gives one name per genre, whatever the store or spelling', () => {
    expect(normalizeGenres(['Acesso Antecipado', 'Acesso antecipado', 'Early Access'])).toEqual(['Acesso antecipado']);
    expect(normalizeGenres(['Independente', 'Indie', 'Multijogador Massivo Online (MMO)'])).toEqual(['Indie', 'Multijogador massivo']);
    expect(normalizeGenres(['Action & adventure', 'Shooter', 'Role playing'])).toEqual(['Ação', 'Aventura', 'Tiros', 'RPG']);
    expect(normalizeGenres(['Racing & flying', 'Card + board', 'Family & kids'])).toEqual(['Corridas', 'Cartas e tabuleiro', 'Família']);
  });

  it('keeps unknown genres and leaves out software categories and "Other"', () => {
    expect(normalizeGenres(['Ação', 'Utilitários', 'Edição de vídeo', 'Other', 'Algo novo'])).toEqual(['Ação', 'Algo novo']);
    expect(normalizeGenres(['Corridas e voo', 'Classics', 'Família e crianças'])).toEqual(['Corridas', 'Clássicos', 'Família']);
  });

  it('adds the Steam tags that are genres and ignores the rest', () => {
    const names = new Map([[1, 'FPS'], [2, 'Horror'], [3, 'Great Soundtrack'], [4, 'Open World'], [5, 'Roguelite']]);
    expect(genresFrom(['Ação'], [1, 2, 3, 4, 5], names)).toEqual(['Ação', 'Tiros', 'Terror', 'Mundo aberto', 'Roguelike']);
    expect(genresFrom(undefined, undefined, names)).toEqual([]);
  });

  it('looks up again the games found before the genres from tags', () => {
    const g = { id: 'steam:1', platform: 'steam', title: 'X' } as Game;
    expect(needsLookup(g, { steamAppId: '1', ok: true, fetchedAt: Date.now() })).toBe(true);
    expect(needsLookup(g, { steamAppId: '1', ok: true, fetchedAt: Date.now(), genresV: 2 })).toBe(false);
  });

  it('every genre has an English name', () => {
    for (const n of KNOWN_GENRES) expect(EN[n], n).toBeTruthy();
  });
});
