import { useEffect, useRef, useState, type ReactElement } from 'react';
import { PLATFORM_LABELS, PlatformId } from '../../shared/types';
import { activeFilterCount, DEFAULT_FILTERS, Filters, PlaytimeFilter, SizeFilter, SortKey, StatusFilter, ViewMode } from './filters';
import { CompactIcon, FilterIcon, GridIcon, ListIcon } from './icons';
import { t, tn } from '../../shared/i18n';

interface Props {
  filters: Filters;
  onChange(f: Filters): void;
  open: boolean;
  onToggle(): void;
  total: number;
  platformCounts: Partial<Record<PlatformId, number>>;
  genres: [string, number][];
}

type Opt<T> = [T, string, number?];

const STATUS: Opt<StatusFilter>[] = [
  ['all', 'Todos'],
  ['installed', 'Instalados'],
  ['notInstalled', 'Por Instalar'],
  ['favorites', '★ Favoritos'],
  ['updates', 'Com Atualização'],
  ['hidden', 'Ocultos']
];
const PLAYTIME: Opt<PlaytimeFilter>[] = [
  ['any', 'Qualquer'],
  ['never', 'Nunca jogado'],
  ['lt10', 'Menos de 10 h'],
  ['10to50', '10 a 50 h'],
  ['gt50', 'Mais de 50 h'],
  ['gt100', 'Mais de 100 h'],
  ['gt500', 'Mais de 500 h'],
  ['gt1000', 'Mais de 1000 h']
];
const SIZE: Opt<SizeFilter>[] = [
  ['any', 'Qualquer'],
  ['lt10', 'Menos de 10 GB'],
  ['10to50', '10 a 50 GB'],
  ['gt50', 'Mais de 50 GB'],
  ['gt100', 'Mais de 100 GB']
];
const SORT: Opt<SortKey>[] = [
  ['az', 'Nome (A–Z)'],
  ['za', 'Nome (Z–A)'],
  ['installedFirst', 'Instalados primeiro'],
  ['playtime', 'Tempo de jogo'],
  ['size', 'Tamanho no disco'],
  ['platform', 'Plataforma']
];

const Chevron = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m6 9 6 6 6-6" />
  </svg>
);
const SortIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M7 4v16M3 8l4-4 4 4M13 7h8M13 12h6M13 17h4" />
  </svg>
);

/** Pill (or box, in the panel) button that opens a list of options. */
function Dropdown<T extends string>(props: {
  label: string;
  icon?: ReactElement;
  box?: boolean;
  options: Opt<T>[];
  /** Multi-select when value is an array */
  value: T | T[];
  onChange(v: T | T[]): void;
  /** Shows "(n)" for a multi-select, or the chosen option for a single one */
  showValue?: boolean;
  defaultValue?: T;
}) {
  const { icon, box, value, onChange, showValue, defaultValue } = props;
  // Labels in the chosen language (genres too: the app keeps one Portuguese name per genre)
  const label = t(props.label);
  const options = props.options.map(([k, l, n]): Opt<T> => [k, t(l), n]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const multi = Array.isArray(value);
  const selected = multi ? (value as T[]) : [value as T];
  const active = multi ? selected.length > 0 : defaultValue !== undefined && value !== defaultValue;
  const text = multi
    ? `${label}${selected.length ? ` (${selected.length})` : ''}`
    : showValue
      ? options.find((o) => o[0] === value)?.[1] ?? label
      : active
        ? `${label}: ${options.find((o) => o[0] === value)?.[1]}`
        : label;

  const pick = (k: T) => {
    if (multi) onChange(selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k]);
    else {
      onChange(k);
      setOpen(false);
    }
  };

  return (
    <div className={`dd ${box ? 'box' : 'pill'}`} ref={ref}>
      <button className={`dd-btn ${active ? 'active' : ''} ${open ? 'open' : ''}`} onClick={() => setOpen((v) => !v)}>
        {icon}
        <span className="dd-text">{text}</span>
        <Chevron />
      </button>
      {open && (
        <div className="dd-menu" role="listbox">
          {options.length === 0 && <div className="dd-empty">{t('Sem opções')}</div>}
          {options.map(([k, l, n]) => {
            const on = selected.includes(k);
            return (
              <button key={k} className={`dd-item ${on ? 'on' : ''}`} role="option" aria-selected={on} onClick={() => pick(k)}>
                <span className={`dd-check ${multi ? 'box' : 'radio'}`}>{on ? '✓' : ''}</span>
                <span className="grow">{l}</span>
                {n !== undefined && <span className="dd-count">{n}</span>}
              </button>
            );
          })}
          {multi && selected.length > 0 && (
            <button className="dd-clear" onClick={() => onChange([])}>
              {t('Limpar')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function FilterPanel({ filters, onChange, open, onToggle, total, platformCounts, genres }: Props) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...filters, [k]: v });
  const platformOpts: Opt<PlatformId>[] = (Object.keys(PLATFORM_LABELS) as PlatformId[])
    .filter((p) => platformCounts[p] || filters.platforms.includes(p))
    .map((p) => [p, t(PLATFORM_LABELS[p]), platformCounts[p] ?? 0]);
  const genreOpts: Opt<string>[] = genres.map(([g, n]) => [g, g, n]);
  const n = activeFilterCount(filters);

  const platform = (box?: boolean) => (
    <Dropdown<PlatformId> box={box} label="Plataforma" options={platformOpts} value={filters.platforms} onChange={(v) => set('platforms', v as PlatformId[])} />
  );
  const status = (box?: boolean) => (
    <Dropdown<StatusFilter> box={box} label="Estado" options={STATUS} value={filters.status} defaultValue="all" onChange={(v) => set('status', v as StatusFilter)} />
  );
  const genre = (box?: boolean) => (
    <Dropdown<string> box={box} label="Géneros" options={genreOpts} value={filters.genres} onChange={(v) => set('genres', v as string[])} />
  );

  return (
    <div className="filter-bar">
      <div className="filter-row">
        <button className={`dd-toggle ${open ? 'on' : ''}`} title={t('Mostrar ou esconder o painel de filtros')} onClick={onToggle}>
          <FilterIcon width={16} />
        </button>
        {platform()}
        {status()}
        {genre()}
        <Dropdown<SortKey> label="Ordenar" icon={<SortIcon />} showValue options={SORT} value={filters.sort} onChange={(v) => set('sort', v as SortKey)} />
        <div className="grow" />
        <span className="muted small">{tn(total, '1 jogo', '{n} jogos')}</span>
        <div className="segmented icons" title={t('Vista')}>
          {(
            [
              ['grid', <GridIcon key="g" width={16} />, 'Mosaicos'],
              ['compact', <CompactIcon key="c" width={16} />, 'Mosaicos pequenos'],
              ['list', <ListIcon key="l" width={16} />, 'Lista']
            ] as [ViewMode, ReactElement, string][]
          ).map(([k, icon, label]) => (
            <button key={k} className={filters.view === k ? 'on' : ''} onClick={() => set('view', k)} title={t(label)}>
              {icon}
            </button>
          ))}
        </div>
      </div>
      {open && (
        <div className="filter-drawer">
          <button className="icon-btn drawer-close" title={t('Fechar')} onClick={onToggle}>
            ✕
          </button>
          <div className="drawer-grid">
            {platform(true)}
            {status(true)}
            {genre(true)}
            <Dropdown<PlaytimeFilter> box label="Tempo de jogo" options={PLAYTIME} value={filters.playtime} defaultValue="any" onChange={(v) => set('playtime', v as PlaytimeFilter)} />
            <Dropdown<SizeFilter> box label="Tamanho no disco" options={SIZE} value={filters.size} defaultValue="any" onChange={(v) => set('size', v as SizeFilter)} />
          </div>
          <div className="drawer-foot">
            <span className="muted small">{t('O tempo de jogo vem da Steam e da Epic (com a conta ligada). O tamanho só é conhecido nos jogos instalados.')}</span>
            <div className="grow" />
            <button className="drawer-btn primary-soft" onClick={onToggle}>
              {t('Aplicar')}
            </button>
            <button className="drawer-btn" disabled={n === 0} onClick={() => onChange({ ...DEFAULT_FILTERS, view: filters.view, sort: filters.sort })}>
              {t('Limpar')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
