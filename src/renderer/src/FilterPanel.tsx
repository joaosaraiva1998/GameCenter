import type { ReactElement } from 'react';
import { activeFilterCount, DEFAULT_FILTERS, Filters, PlaytimeFilter, SizeFilter, SortKey, StatusFilter, ViewMode } from './filters';
import { CompactIcon, FilterIcon, GridIcon, ListIcon } from './icons';

interface Props {
  filters: Filters;
  onChange(f: Filters): void;
  open: boolean;
  onToggle(): void;
  activeCount: number;
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange(v: T): void }) {
  return (
    <div className="segmented">
      {options.map(([k, l]) => (
        <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>
          {l}
        </button>
      ))}
    </div>
  );
}

export function FilterPanel({ filters, onChange, open, onToggle, activeCount }: Props) {
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => onChange({ ...filters, [k]: v });
  return (
    <div className="filter-bar">
      <div className="filter-row">
        <Segmented<StatusFilter>
          value={filters.status}
          onChange={(v) => set('status', v)}
          options={[
            ['all', 'Todos'],
            ['installed', 'Instalados'],
            ['notInstalled', 'Por instalar'],
            ['favorites', '★ Favoritos'],
            ['updates', 'Com atualização'],
            ['hidden', 'Ocultos']
          ]}
        />
        <button className={`btn-ghost ${open || activeCount > (filters.status !== 'all' ? 1 : 0) + (filters.platforms.length ? 1 : 0) ? 'on' : ''}`} onClick={onToggle}>
          <FilterIcon width={16} /> Mais filtros
        </button>
        <div className="grow" />
        <label className="sort">
          Ordenar
          <select value={filters.sort} onChange={(e) => set('sort', e.target.value as SortKey)}>
            <option value="az">Nome (A–Z)</option>
            <option value="za">Nome (Z–A)</option>
            <option value="installedFirst">Instalados primeiro</option>
            <option value="playtime">Tempo de jogo</option>
            <option value="size">Tamanho no disco</option>
            <option value="platform">Plataforma</option>
          </select>
        </label>
        <div className="segmented icons" title="Vista">
          {(
            [
              ['grid', <GridIcon key="g" width={16} />, 'Mosaicos'],
              ['compact', <CompactIcon key="c" width={16} />, 'Mosaicos pequenos'],
              ['list', <ListIcon key="l" width={16} />, 'Lista']
            ] as [ViewMode, ReactElement, string][]
          ).map(([k, icon, label]) => (
            <button key={k} className={filters.view === k ? 'on' : ''} onClick={() => set('view', k)} title={label}>
              {icon}
            </button>
          ))}
        </div>
      </div>
      {open && (
        <div className="filter-row more">
          <label>
            Tempo de jogo
            <Segmented<PlaytimeFilter>
              value={filters.playtime}
              onChange={(v) => set('playtime', v)}
              options={[
                ['any', 'Qualquer'],
                ['never', 'Nunca jogado'],
                ['lt10', '< 10 h'],
                ['10to50', '10–50 h'],
                ['gt50', '> 50 h']
              ]}
            />
          </label>
          <label>
            Tamanho no disco
            <Segmented<SizeFilter>
              value={filters.size}
              onChange={(v) => set('size', v)}
              options={[
                ['any', 'Qualquer'],
                ['lt10', '< 10 GB'],
                ['10to50', '10–50 GB'],
                ['gt50', '> 50 GB']
              ]}
            />
          </label>
          {activeFilterCount(filters) > 0 && (
            <button className="link" onClick={() => onChange({ ...DEFAULT_FILTERS, view: filters.view, sort: filters.sort })}>
              Limpar filtros ({activeFilterCount(filters)})
            </button>
          )}
          <span className="muted small">O tempo de jogo vem da Steam (com a conta ligada). O tamanho só é conhecido nos jogos instalados.</span>
        </div>
      )}
    </div>
  );
}
