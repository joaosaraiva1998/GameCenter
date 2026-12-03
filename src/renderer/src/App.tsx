import type { ReactElement } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Game, LibrarySnapshot, PLATFORM_LABELS, PlatformId, Settings } from '../../shared/types';
import { SettingsDialog } from './SettingsDialog';
import { AccountsDialog } from './AccountsDialog';
import { Cover, GameTile, RunKind } from './GameTile';
import { Hero } from './Hero';
import { GameDetails, DetailAction } from './GameDetails';
import { UpdatesView } from './UpdatesView';
import { hasPendingUpdate } from './updates';
import { FilterPanel } from './FilterPanel';
import { activeFilterCount, applyFilters, DEFAULT_FILTERS, Filters, genreCounts, pickFeatured } from './filters';
import { AccountsIcon, HomeIcon, LibraryIcon, RefreshIcon, SearchIcon, SettingsIcon, UpdateIcon } from './icons';
import { LogoWordmark } from './Logo';

type View = 'home' | 'library' | 'updates';

function timeAgo(t: number): string {
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 60) return min <= 1 ? 'agora mesmo' : `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return d === 1 ? 'ontem' : `há ${d} dias`;
  return new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' });
}
const FILTERS_KEY = 'gc.filters';

function loadFilters(): Filters {
  try {
    return { ...DEFAULT_FILTERS, ...JSON.parse(localStorage.getItem(FILTERS_KEY) ?? '{}'), query: '' };
  } catch {
    return DEFAULT_FILTERS;
  }
}

function Row({ title, games, onMore, render }: { title: string; games: Game[]; onMore?: () => void; render: (g: Game) => ReactElement }) {
  const ref = useRef<HTMLDivElement>(null);
  if (!games.length) return null;
  const scroll = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <section className="row-section">
      <div className="row-head">
        <h2>{title}</h2>
        <span className="muted small">{games.length}</span>
        {onMore && <button className="link" onClick={onMore}>Ver todos</button>}
        <div className="row-nav">
          <button className="icon-btn" onClick={() => scroll(-1)} aria-label="Anterior">‹</button>
          <button className="icon-btn" onClick={() => scroll(1)} aria-label="Seguinte">›</button>
        </div>
      </div>
      <div className="row-scroll" ref={ref}>
        {games.slice(0, 30).map(render)}
      </div>
    </section>
  );
}

export function App() {
  const [lib, setLib] = useState<LibrarySnapshot>({ scannedAt: null, results: [] });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [scanning, setScanning] = useState(false);
  const [view, setView] = useState<View>('home');
  const [filters, setFilters] = useState<Filters>(loadFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [dialog, setDialog] = useState<null | 'settings' | 'accounts'>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [allGenres, setAllGenres] = useState(false);
  const [railOpen, setRailOpen] = useState(() => localStorage.getItem('gc.rail') === 'open');
  useEffect(() => localStorage.setItem('gc.rail', railOpen ? 'open' : 'closed'), [railOpen]);

  const rescan = useCallback(async () => {
    setScanning(true);
    try {
      setLib(await window.gameCenter.rescan());
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      setSettings(await window.gameCenter.getSettings());
      setLib(await window.gameCenter.getLibrary());
      rescan();
    })();
    return window.gameCenter.onLibraryUpdated((s) => setLib({ ...s }));
  }, [rescan]);

  useEffect(() => {
    const { query: _q, ...persist } = filters;
    localStorage.setItem(FILTERS_KEY, JSON.stringify(persist));
  }, [filters]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const allGames = useMemo(() => lib.results.flatMap((r) => r.games), [lib]);
  const fav = useMemo(() => new Set(settings?.favorites ?? []), [settings]);
  const hidden = useMemo(() => new Set(settings?.hidden ?? []), [settings]);
  const visibleGames = useMemo(() => allGames.filter((g) => !hidden.has(g.id)), [allGames, hidden]);
  const filtered = useMemo(() => applyFilters(allGames, filters, fav, hidden), [allGames, filters, fav, hidden]);
  const featured = useMemo(() => pickFeatured(visibleGames, fav), [visibleGames, fav]);

  const platformCounts = useMemo(() => {
    const c: Partial<Record<PlatformId, number>> = {};
    for (const g of applyFilters(allGames, { ...filters, platforms: [] }, fav, hidden)) c[g.platform] = (c[g.platform] ?? 0) + 1;
    return c;
  }, [allGames, filters, fav, hidden]);

  // Counts follow the other active filters, so each number is what you get by picking that genre.
  const genres = useMemo(() => {
    const base = applyFilters(allGames, { ...filters, genres: [] }, fav, hidden);
    const counts = genreCounts(base);
    const missing = filters.genres.filter((x) => !counts.some(([n]) => n === x));
    return [...counts, ...missing.map((x): [string, number] => [x, 0])];
  }, [allGames, filters, fav, hidden]);

  const updateSettings = async (next: Settings) => setSettings(await window.gameCenter.saveSettings(next));

  const toggleIn = (key: 'favorites' | 'hidden', g: Game) => {
    if (!settings) return;
    const set = new Set(settings[key]);
    const adding = !set.has(g.id);
    adding ? set.add(g.id) : set.delete(g.id);
    updateSettings({ ...settings, [key]: [...set] });
    if (key === 'favorites') setToast(adding ? `${g.title} adicionado aos favoritos` : `${g.title} removido dos favoritos`);
    else setToast(adding ? `${g.title} ocultado` : `${g.title} voltou à biblioteca`);
  };

  const run = async (g: Game, which: RunKind | DetailAction) => {
    const action =
      which === 'folder'
        ? g.installPath
          ? { kind: 'folder' as const, path: g.installPath }
          : undefined
        : which === 'update'
          ? g.updateAction
          : which === 'verify'
            ? g.verifyAction
            : g[which];
    if (!action) return setToast('Esta ação não está disponível para este jogo.');
    let r = await window.gameCenter.run(action);
    if (!r.ok && which === 'launch' && g.launchFallback) r = await window.gameCenter.run(g.launchFallback);
    if (r.ok && which === 'launch' && settings) {
      updateSettings({ ...settings, lastPlayed: { ...(settings.lastPlayed ?? {}), [g.id]: new Date().toISOString() } });
    }
    setToast(
      r.ok
        ? `${
            which === 'install' ? 'A abrir' : which === 'folder' ? 'A abrir a pasta de' : which === 'update' ? 'A abrir a atualização de' : which === 'verify' ? 'A verificar' : 'A iniciar'
          } ${g.title}…`
        : `Erro: ${r.error}`
    );
  };

  const tile = (g: Game, mode: Filters['view'] = 'grid') => (
    <GameTile
      key={g.id}
      game={g}
      view={mode}
      favorite={fav.has(g.id)}
      hidden={hidden.has(g.id)}
      onRun={(w) => run(g, w)}
      onToggleFavorite={() => toggleIn('favorites', g)}
      onToggleHidden={() => toggleIn('hidden', g)}
      onOpen={() => setDetailsId(g.id)}
    />
  );
  const details = detailsId ? allGames.find((g) => g.id === detailsId) : undefined;
  const pendingUpdates = visibleGames.filter(hasPendingUpdate);
  const playedAt = (g: Game) => {
    const a = g.lastPlayed ? Date.parse(g.lastPlayed) : 0;
    const b = settings?.lastPlayed?.[g.id] ? Date.parse(settings.lastPlayed[g.id]) : 0;
    return Math.max(a, b);
  };
  const recent = visibleGames
    .filter((g) => g.installed && playedAt(g) > 0)
    .sort((a, b) => playedAt(b) - playedAt(a))
    .slice(0, 6);

  const openLibrary = (patch: Partial<Filters> = {}) => {
    setFilters((f) => ({ ...f, ...patch }));
    setView('library');
  };

  const byPlaytime = (a: Game, b: Game) => (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0) || a.title.localeCompare(b.title);
  const byTitle = (a: Game, b: Game) => a.title.localeCompare(b.title, 'pt');
  const favGames = visibleGames.filter((g) => fav.has(g.id)).sort(byTitle);
  const installed = visibleGames.filter((g) => g.installed);
  const mostPlayed = installed.filter((g) => g.playtimeMinutes).sort(byPlaytime);
  const notInstalled = visibleGames.filter((g) => !g.installed).sort(byTitle);
  const nFilters = activeFilterCount(filters);
  const notes = lib.results.flatMap((r) =>
    [...(r.notes ?? []), ...(r.error ? [`Erro: ${r.error}`] : [])].map((n) => ({ platform: r.platform, text: n }))
  );

  return (
    <div className="shell">
      <nav className={`rail ${railOpen ? 'open' : ''}`}>
        <button className="rail-top" onClick={() => setRailOpen((v) => !v)} title={railOpen ? 'Encolher barra lateral' : 'Expandir barra lateral'}>
          <LogoWordmark />
        </button>
        <button className={view === 'home' ? 'active' : ''} onClick={() => setView('home')} title="Início">
          <HomeIcon /> <span>Início</span>
        </button>
        <button className={view === 'library' ? 'active' : ''} onClick={() => setView('library')} title="Biblioteca">
          <LibraryIcon /> <span>Biblioteca</span>
          <em className="rail-count">{visibleGames.length}</em>
        </button>
        <button className={view === 'updates' ? 'active' : ''} onClick={() => setView('updates')} title="Atualizações">
          <UpdateIcon /> <span>Atualizações</span>
          {pendingUpdates.length > 0 && <b className="rail-badge">{pendingUpdates.length}</b>}
          {pendingUpdates.length > 0 && <em className="rail-count">{pendingUpdates.length}</em>}
        </button>
        {recent.length > 0 && (
          <div className="rail-recent">
            <div className="rail-section">Jogados recentemente</div>
            {recent.map((g) => (
              <button key={g.id} className="recent-item" title={`${g.title} · duplo clique para jogar`} onClick={() => setDetailsId(g.id)} onDoubleClick={() => run(g, 'launch')}>
                <Cover game={g} className="recent-cover" />
                <span className="recent-text">
                  <span className="recent-title">{g.title}</span>
                  <span className="recent-when">{timeAgo(playedAt(g))}</span>
                </span>
              </button>
            ))}
          </div>
        )}
        <div className="rail-spacer" />
        <button onClick={rescan} disabled={scanning} title="Atualizar biblioteca" className={scanning ? 'spinning' : ''}>
          <RefreshIcon /> <span>{scanning ? 'A atualizar…' : 'Atualizar'}</span>
        </button>
        <button onClick={() => setDialog('accounts')} title="Contas">
          <AccountsIcon /> <span>Contas</span>
        </button>
        <button onClick={() => setDialog('settings')} title="Definições">
          <SettingsIcon /> <span>Definições</span>
        </button>
      </nav>

      <div className={`main ${view === 'home' && featured ? 'over-hero' : ''}`}>
        <header className="topbar">
          <div className="search">
            <SearchIcon width={18} />
            <input
              placeholder="Pesquisar na tua biblioteca"
              value={filters.query}
              onChange={(e) => {
                setFilters({ ...filters, query: e.target.value });
                if (e.target.value && view !== 'library') setView('library');
              }}
            />
          </div>
          {view === 'library' && (
            <div className="topbar-stats muted small">
              {installed.length} instalados · {visibleGames.length - installed.length} por instalar
              {lib.scannedAt && !scanning && ` · atualizado às ${new Date(lib.scannedAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}`}
            </div>
          )}
        </header>

        <div className="content">
          {view === 'updates' ? (
            <UpdatesView
              games={visibleGames}
              onOpen={(g) => setDetailsId(g.id)}
              onUpdate={(g) => run(g, 'update')}
              onLaunch={(g) => run(g, 'launch')}
              onOpenSteamDownloads={async () => {
                await window.gameCenter.run({ kind: 'url', url: 'steam://nav/downloads' });
                setToast('A abrir as transferências da Steam…');
              }}
              onSteamKeepUpdated={async () => {
                if (!window.confirm('Os jogos da Steam em "Atualizar ao iniciar" passam a "Manter sempre atualizado", e a Steam começa logo a atualizá-los.\n\nA Steam vai fechar e voltar a abrir. Continuar?')) return;
                setToast('A reiniciar a Steam para ativar as atualizações automáticas…');
                const r = await window.gameCenter.steamKeepUpdated();
                setToast(!r.ok ? (r.error ?? 'Não consegui mudar as atualizações da Steam.') : r.changed ? `${r.changed} jogos passam a atualizar sozinhos. A Steam já está a reabrir.` : 'Os jogos da Steam já estavam a atualizar sozinhos.');
              }}
            />
          ) : view === 'home' ? (
            <>
              {featured ? (
                <Hero game={featured} favorite={fav.has(featured.id)} onRun={(w) => run(featured, w)} onToggleFavorite={() => toggleIn('favorites', featured)} />
              ) : (
                <div className="empty">{scanning ? 'A procurar jogos nas tuas plataformas…' : 'Ainda não encontrei jogos. Liga as tuas contas em Contas ou adiciona jogos nas Definições.'}</div>
              )}
              <div className="rows">
                {pendingUpdates.length > 0 && (
                  <button className="update-banner" onClick={() => setView('updates')}>
                    <UpdateIcon width={18} /> {pendingUpdates.length === 1 ? '1 jogo tem' : `${pendingUpdates.length} jogos têm`} atualizações por instalar
                    <span className="link">Ver atualizações</span>
                  </button>
                )}
                <Row title="Favoritos" games={favGames} onMore={() => openLibrary({ status: 'favorites', platforms: [] })} render={(g) => tile(g)} />
                <Row title="Mais jogados" games={mostPlayed} onMore={() => openLibrary({ status: 'installed', sort: 'playtime', platforms: [] })} render={(g) => tile(g)} />
                <Row title="Instalados" games={[...installed].sort(byTitle)} onMore={() => openLibrary({ status: 'installed', platforms: [] })} render={(g) => tile(g)} />
                <Row title="Por instalar" games={notInstalled} onMore={() => openLibrary({ status: 'notInstalled', platforms: [] })} render={(g) => tile(g)} />
                {favGames.length === 0 && visibleGames.length > 0 && (
                  <p className="hint muted small">Dica: carrega na ☆ de um jogo, ou no menu ⋯, para o pores nos Favoritos.</p>
                )}
              </div>
            </>
          ) : (
            <div className="library">
              <div className="library-head">
                <h1>Biblioteca</h1>
                <span className="muted">{filtered.length} jogos</span>
                <div className="chips">
                  <button className={`chip ${filters.platforms.length === 0 ? 'on' : ''}`} onClick={() => setFilters({ ...filters, platforms: [] })}>
                    Todas
                  </button>
                  {(Object.keys(PLATFORM_LABELS) as PlatformId[])
                    .filter((p) => platformCounts[p] || filters.platforms.includes(p))
                    .map((p) => {
                      const on = filters.platforms.includes(p);
                      return (
                        <button
                          key={p}
                          className={`chip ${on ? 'on' : ''}`}
                          onClick={() =>
                            setFilters({ ...filters, platforms: on ? filters.platforms.filter((x) => x !== p) : [...filters.platforms, p] })
                          }
                        >
                          <span className={`dot ${p}`} /> {PLATFORM_LABELS[p]} <span className="chip-count">{platformCounts[p] ?? 0}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
              {genres.length > 0 && (
                <div className="genre-chips">
                  <span className="label">Géneros</span>
                  {(allGenres ? genres : genres.slice(0, 12)).map(([name, n]) => {
                    const on = filters.genres.includes(name);
                    return (
                      <button
                        key={name}
                        className={`chip genre ${on ? 'on' : ''}`}
                        onClick={() => setFilters({ ...filters, genres: on ? filters.genres.filter((x) => x !== name) : [...filters.genres, name] })}
                      >
                        {name} <span className="chip-count">{n}</span>
                      </button>
                    );
                  })}
                  {genres.length > 12 && (
                    <button className="link small" onClick={() => setAllGenres((v) => !v)}>
                      {allGenres ? 'Menos' : `+${genres.length - 12} géneros`}
                    </button>
                  )}
                  {filters.genres.length > 0 && (
                    <button className="link small" onClick={() => setFilters({ ...filters, genres: [] })}>
                      Limpar géneros
                    </button>
                  )}
                </div>
              )}
              <FilterPanel filters={filters} onChange={setFilters} open={showFilters} onToggle={() => setShowFilters((v) => !v)} activeCount={nFilters} />
              {filters.platforms.length === 1 &&
                notes
                  .filter((n) => n.platform === filters.platforms[0])
                  .map((n, i) => (
                    <div key={i} className="note">{n.text}</div>
                  ))}
              {filtered.length === 0 ? (
                <div className="empty">
                  Nenhum jogo corresponde aos filtros.{' '}
                  <button className="link" onClick={() => setFilters({ ...DEFAULT_FILTERS, view: filters.view, sort: filters.sort })}>
                    Limpar filtros
                  </button>
                </div>
              ) : (
                <div className={`grid ${filters.view}`}>{filtered.map((g) => tile(g, filters.view))}</div>
              )}
            </div>
          )}
        </div>
      </div>

      {dialog === 'settings' && settings && (
        <SettingsDialog
          settings={settings}
          results={lib.results}
          onClose={() => setDialog(null)}
          onSave={async (s) => {
            await updateSettings(s);
            setDialog(null);
            rescan();
          }}
        />
      )}
      {dialog === 'accounts' && settings && (
        <AccountsDialog
          settings={settings}
          onClose={() => setDialog(null)}
          onChanged={async (next) => {
            if (next) await updateSettings(next);
            rescan();
          }}
        />
      )}
      {details && (
        <GameDetails
          game={details}
          favorite={fav.has(details.id)}
          hidden={hidden.has(details.id)}
          onClose={() => setDetailsId(null)}
          onRun={(a) => run(details, a)}
          onToggleFavorite={() => toggleIn('favorites', details)}
          onToggleHidden={() => toggleIn('hidden', details)}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
