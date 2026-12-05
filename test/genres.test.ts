import { describe, expect, it } from 'vitest';
import { normalizeGenres } from '../src/shared/genres';
import { applyMeta } from '../src/main/metadata';
import { EN } from '../src/shared/i18n.en';
import { Game } from '../src/shared/types';

describe('genres', () => {
  it('brings every store name of a genre to one Portuguese name', () => {
    expect(normalizeGenres(['Action & adventure', 'Ação', 'Strategy'])).toEqual(['Ação', 'Aventura', 'Estratégia']);
    expect(normalizeGenres(['Role playing', 'Shooter', 'Card & board', 'Classics', 'Simulation'])).toEqual([
      'RPG',
      'Tiros',
      'Cartas e tabuleiro',
      'Clássicos',
      'Simulação'
    ]);
    expect(normalizeGenres(['Other', ' ', 'Indie', 'Independente'])).toEqual(['Indie']);
    expect(normalizeGenres(['Utilitários'])).toEqual(['Utilitários']);
    expect(normalizeGenres(undefined)).toBeUndefined();
  });

  it('every genre name has an English translation', () => {
    const names = ['Action & adventure', 'Shooter', 'Card & board', 'Classics', 'Platformer', 'Fighting', 'Music', 'Family & kids', 'Educational', 'Multi-Player Online Battle Arena', 'Puzzle & trivia', 'Racing & flying', 'Sports', 'Free to play', 'Early access', 'Massively multiplayer'];
    for (const g of normalizeGenres(names)!) expect(EN[g], g).toBeTruthy();
  });

  it('is applied to games without store metadata too', () => {
    const g = { id: 'xbox:x', platform: 'xbox', platformGameId: 'x', title: 'X', installed: false, genres: ['Action & adventure', 'Other'] } as Game;
    expect(applyMeta(g, undefined).genres).toEqual(['Ação', 'Aventura']);
  });
});
