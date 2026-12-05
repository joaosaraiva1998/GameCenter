import { describe, expect, it } from 'vitest';
import { missingInfo } from '../src/renderer/src/missingInfo';
import type { Game } from '../src/shared/types';

const base = { id: 'x', platformGameId: 'x', title: 'X' };

describe('missingInfo', () => {
  it('explains what an installed Epic game lacks', () => {
    const g: Game = { ...base, platform: 'epic', installed: true, genres: ['RPG'], update: { status: 'upToDate', installedVersion: '1' } };
    const m = missingInfo(g);
    expect(m.some((x) => x.startsWith('Tempo de jogo: a Epic'))).toBe(true);
    expect(m.some((x) => x.startsWith('Tamanho no disco'))).toBe(true);
    expect(m.some((x) => x.startsWith('Versão instalada'))).toBe(false);
  });

  it('says nothing is missing for a complete Steam game', () => {
    const g: Game = {
      ...base,
      platform: 'steam',
      installed: true,
      genres: ['Corrida'],
      playtimeMinutes: 10,
      sizeBytes: 1,
      update: { status: 'upToDate', installedVersion: 'build 1', lastUpdated: '2026-01-01' }
    };
    expect(missingInfo(g)).toEqual([]);
  });
});
