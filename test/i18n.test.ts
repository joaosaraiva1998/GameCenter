import { afterEach, describe, expect, it } from 'vitest';
import { setLang, t, tn } from '../src/shared/i18n';
import { EN } from '../src/shared/i18n.en';
import { langFromInstallerId } from '../src/main/language';

afterEach(() => setLang('pt'));

describe('i18n', () => {
  it('keeps Portuguese by default and translates to English', () => {
    expect(t('Biblioteca')).toBe('Biblioteca');
    setLang('en');
    expect(t('Biblioteca')).toBe('Library');
    expect(tn(3, '1 jogo', '{n} jogos')).toBe('3 games');
    expect(t('Texto sem tradução')).toBe('Texto sem tradução');
  });

  it('every English text keeps the placeholders of the Portuguese one', () => {
    for (const [pt, en] of Object.entries(EN)) {
      const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
      expect(vars(en), pt).toBe(vars(pt));
    }
  });

  it('reads the language picked in the installer', () => {
    expect(langFromInstallerId('2070')).toBe('pt');
    expect(langFromInstallerId('1033')).toBe('en');
    expect(langFromInstallerId(undefined)).toBeUndefined();
  });
});
