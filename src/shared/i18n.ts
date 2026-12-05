import { EN } from './i18n.en';

/** App languages: Portuguese (the source text) and English. */
export type Lang = 'pt' | 'en';

let current: Lang = 'pt';

export function setLang(l: Lang | undefined): void {
  current = l === 'en' ? 'en' : 'pt';
}

export const getLang = (): Lang => current;

/** Locale for dates and numbers. */
export const locale = (): string => (current === 'en' ? 'en-GB' : 'pt-PT');

/**
 * Text in the current language. The Portuguese text is the key; `{name}` placeholders
 * are filled from `vars`. Text without a translation stays in Portuguese.
 */
export function t(pt: string, vars?: Record<string, string | number | null | undefined>): string {
  const s = current === 'en' ? (EN[pt] ?? pt) : pt;
  return vars ? s.replace(/\{(\w+)\}/g, (m: string, k: string) => (k in vars ? String(vars[k] ?? '') : m)) : s;
}

/** Singular or plural by count: tn(n, '1 jogo', '{n} jogos'). */
export const tn = (n: number, one: string, many: string, vars?: Record<string, string | number | null | undefined>) =>
  t(n === 1 ? one : many, { n, ...vars });
