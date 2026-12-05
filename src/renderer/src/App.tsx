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
import { homeRows, homeRowTitle } from './homeRows';
import { getLang, locale, setLang, t, tn } from '../../shared/i18n';

type View = 'home' | 'library' | 'updates';

function timeAgo(when: number): string {
  const min = Math.round((Date.now() - when) / 60000);
  if (min < 60) return min <= 1 ? t('agora mesmo') : t('há {n} min', { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return t('há {n} h', { n: h });
  const d = Math.round(h / 24);
  if (d < 30) return d === 1 ? t('ontem') : t('há {n} dias', { n: d });
  return new Date(when).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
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
        {onMore && <button className="link" onClick={onMore}>{t('Ver todos')}</button>}
        <div className="row-nav">
          <button className="icon-btn" onClick={() => scroll(-1)} aria-label={t('Anterior')}>‹</button>
          <button className="icon-btn" onClick={() => scroll(1)} aria-label={t('Seguinte')}>›</button>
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
  // Every text below is read in the chosen language
  setLang(settings?.language);
  const [scanning, setScanning] = useState(false);
  const [view, setView] = useState<View>('home');
  const [filters, setFilters] = useState<Filters>(loadFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [dialog, setDialog] = useState<null | 'settings' | 'accounts'>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [railOpen, setRailOpen] = useState(() => localStorage.getItem('gc.rail') === 'open');
  useEffect(() => localStorage.setItem('gc.rail', railOpen ? 'open' : 'closed'), [railOpen]);

  // Several rescans can overlap (e.g. linking platforms one after another): keep the spinner
  // until the last one ends, and never show an older result over a newer one
  const scans = useRef({ started: 0, pending: 0 });
  const rescan = useCallback(async () => {
    const n = ++scans.current.started;
    scans.current.pending++;
    setScanning(true);
    try {
      const snap = await window.gameCenter.rescan();
      if (n === scans.current.started) setLib(snap);
    } finally {
      if (--scans.current.pending === 0) setScanning(false);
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
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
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
    if (key === 'favorites') setToast(t(adding ? '{title} adicionado aos favoritos' : '{title} removido dos favoritos', { title: g.title }));
    else setToast(t(adding ? '{title} ocultado' : '{title} voltou à biblioteca', { title: g.title }));
  };

  /** Starts pending Steam updates now (one game or all); Steam restarts to pick it up. */
  const steamUpdateNow = async (g?: Game) => {
    const ask = g
      ? t('"{title}" começa a atualizar já (prioridade alta).\n\nA Steam vai fechar e voltar a abrir. Continuar?', { title: g.title })
      : t('Os jogos da Steam com atualização pendente começam a atualizar já (prioridade alta).\n\nA Steam vai fechar e voltar a abrir. Continuar?');
    if (!window.confirm(ask)) return;
    setToast(t('A reiniciar a Steam para começar a atualização…'));
    const r = await window.gameCenter.steamKeepUpdated(g ? [g.platformGameId] : undefined);
    setToast(
      !r.ok
        ? t(r.error ?? 'Não consegui iniciar a atualização na Steam.')
        : r.changed
          ? t('{what}: a atualizar. A Steam está a reabrir.', { what: g ? g.title : tn(r.changed, '1 jogo', '{n} jogos') })
          : t('Não há atualizações da Steam por iniciar.')
    );
  };

  /** Uninstalling can't be undone: always ask first, then hand over to the platform's own uninstaller. */
  const uninstall = async (g: Game) => {
    if (!g.uninstallAction) return setToast(t('Esta ação não está disponível para este jogo.'));
    const where =
      g.platform === 'steam'
        ? t('A Steam vai pedir para confirmares.')
        : g.platform === 'epic'
          ? t('Abro o jogo no launcher da Epic: desinstala lá, no menu ⋯ do jogo.')
          : g.platform === 'xbox'
            ? t('Abro as Aplicações do Windows: procura o jogo e escolhe Desinstalar.')
            : t('Abro o desinstalador do jogo.');
    if (!window.confirm(t('Desinstalar {title}? Os ficheiros do jogo são apagados deste PC (os jogos guardados na nuvem não). {where}', { title: g.title, where }))) return;
    const r = await window.gameCenter.run(g.uninstallAction);
    setToast(r.ok ? t('A abrir a desinstalação de {title}…', { title: g.title }) : t('Erro: {error}', { error: t(r.error ?? '') }));
    // The library picks up the change on the next refresh
    if (r.ok) setTimeout(() => void rescan(), 60_000);
  };

  /** Where to finish the check in launchers that cannot be told which game to verify. */
  const VERIFY_HINT: Partial<Record<Game['platform'], string>> = {
    gog: 'No GOG Galaxy: Gerir instalação > Verificar/Reparar em {title}.',
    ea: 'Na app EA: em {title}, ⋯ > Reparar.',
    ubisoft: 'No Ubisoft Connect: {title} > Propriedades > Verificar ficheiros.',
    battlenet: 'No Battle.net: {title} > ⚙ > Analisar e reparar.',
    xbox: 'Nas Definições: {title} > Opções avançadas > Reparar.'
  };

  const run = async (g: Game, which: RunKind | DetailAction) => {
    if (which === 'update' && g.platform === 'steam' && hasPendingUpdate(g)) return steamUpdateNow(g);
    if (which === 'uninstall') return uninstall(g);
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
    if (!action) return setToast(t('Esta ação não está disponível para este jogo.'));
    let r = await window.gameCenter.run(action);
    if (!r.ok && which === 'launch' && g.launchFallback) r = await window.gameCenter.run(g.launchFallback);
    if (r.ok && which === 'launch' && settings) {
      updateSettings({ ...settings, lastPlayed: { ...(settings.lastPlayed ?? {}), [g.id]: new Date().toISOString() } });
    }
    setToast(
      r.ok
        ? t(
            which === 'install'
              ? 'A abrir {title}…'
              : which === 'folder'
                ? 'A abrir a pasta de {title}…'
                : which === 'update'
                  ? 'A abrir a atualização de {title}…'
                  : which === 'verify'
                    ? VERIFY_HINT[g.platform] ?? 'A verificar {title}…'
                    : 'A iniciar {title}…',
            { title: g.title }
          )
        : t('Erro: {error}', { error: t(r.error ?? '') })
    );
  };

  const tile = (g: Game, mode: Filters['view'] | 'card' = 'grid') => (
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
  const byTitle = (a: Game, b: Game) => a.title.localeCompare(b.title, locale());
  const favGames = visibleGames.filter((g) => fav.has(g.id)).sort(byTitle);
  const installed = visibleGames.filter((g) => g.installed);
  const mostPlayed = installed.filter((g) => g.playtimeMinutes).sort(byPlaytime);
  const notInstalled = visibleGames.filter((g) => !g.installed).sort(byTitle);
  const nFilters = activeFilterCount(filters);
  const notes = lib.results.flatMap((r) =>
    [...(r.notes ?? []).map((n) => t(n)), ...(r.error ? [t('Erro: {error}', { error: t(r.error) })] : [])].map((n) => ({ platform: r.platform, text: n }))
  );

  return (
    <div className="shell">
      <nav className={`rail ${railOpen ? 'open' : ''}`}>
        <button className="rail-top" onClick={() => setRailOpen((v) => !v)} title={t(railOpen ? 'Encolher barra lateral' : 'Expandir barra lateral')}>
          <LogoWordmark />
        </button>
        <button className={view === 'home' ? 'active' : ''} onClick={() => setView('home')} title={t('Início')}>
          <HomeIcon /> <span>{t('Início')}</span>
        </button>
        <button className={view === 'library' ? 'active' : ''} onClick={() => setView('library')} title={t('Biblioteca')}>
          <LibraryIcon /> <span>{t('Biblioteca')}</span>
          <em className="rail-count">{visibleGames.length}</em>
        </button>
        <button className={view === 'updates' ? 'active' : ''} onClick={() => setView('updates')} title={t('Atualizações')}>
          <UpdateIcon /> <span>{t('Atualizações')}</span>
          {pendingUpdates.length > 0 && <b className="rail-badge">{pendingUpdates.length}</b>}
          {pendingUpdates.length > 0 && <em className="rail-count">{pendingUpdates.length}</em>}
        </button>
        {recent.length > 0 && (
          <div className="rail-recent">
            <div className="rail-section">{t('Jogados Recentemente')}</div>
            <div className="recent-list">
              {recent.map((g) => (
                <button key={g.id} className="recent-item" title={t('{title} · duplo clique para jogar', { title: g.title })} onClick={() => setDetailsId(g.id)} onDoubleClick={() => run(g, 'launch')}>
                  <Cover game={g} className="recent-cover" />
                  <span className="recent-text">
                    <span className="recent-title">{g.title}</span>
                    <span className="recent-when">{timeAgo(playedAt(g))}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="rail-spacer" />
        <button onClick={rescan} disabled={scanning} title={t('Atualizar biblioteca')} className={scanning ? 'spinning' : ''}>
          <RefreshIcon /> <span>{scanning ? t('A atualizar…') : getLang() === 'en' ? 'Refresh' : 'Atualizar'}</span>
        </button>
        <button onClick={() => setDialog('accounts')} title={t('Contas')}>
          <AccountsIcon /> <span>{t('Contas')}</span>
        </button>
        <button onClick={() => setDialog('settings')} title={t('Definições')}>
          <SettingsIcon /> <span>{t('Definições')}</span>
        </button>
      </nav>

      <div className={`main ${view === 'home' && featured ? 'over-hero' : ''}`}>
        <header className="topbar">
          <div className="search">
            <SearchIcon width={18} />
            <input
              placeholder={t('Pesquisar na tua biblioteca')}
              value={filters.query}
              onChange={(e) => {
                setFilters({ ...filters, query: e.target.value });
                if (e.target.value && view !== 'library') setView('library');
              }}
            />
          </div>
          {view === 'library' && (
            <div className="topbar-stats muted small">
              {t('{a} instalados · {b} por instalar', { a: installed.length, b: visibleGames.length - installed.length })}
              {lib.scannedAt && !scanning && (
                <span className="stats-time">
                  {t(' · atualizado às {time}', { time: new Date(lib.scannedAt).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) })}
                </span>
              )}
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
                setToast(t('A abrir as transferências da Steam…'));
              }}
              onSteamKeepUpdated={() => steamUpdateNow()}
            />
          ) : view === 'home' ? (
            <>
              {featured ? (
                <Hero game={featured} favorite={fav.has(featured.id)} onRun={(w) => run(featured, w)} onToggleFavorite={() => toggleIn('favorites', featured)} />
              ) : (
                <div className="empty">
                  {t(scanning ? 'A procurar jogos nas tuas plataformas…' : 'Ainda não encontrei jogos. Liga as tuas contas em Contas ou adiciona jogos nas Definições.')}
                </div>
              )}
              <div className="rows">
                {pendingUpdates.length > 0 && (
                  <button className="update-banner" onClick={() => setView('updates')}>
                    <UpdateIcon width={18} /> {tn(pendingUpdates.length, '1 jogo tem atualizações por instalar', '{n} jogos têm atualizações por instalar')}
                    <span className="link">{t('Ver atualizações')}</span>
                  </button>
                )}
                {homeRows(settings?.homeHidden, settings?.homeOrder).map((r) => {
                  const p = r.platform;
                  const games =
                    r.id === 'favorites'
                      ? favGames
                      : r.id === 'mostPlayed'
                        ? mostPlayed
                        : r.id === 'installed'
                          ? [...installed].sort(byTitle)
                          : r.kind === 'installed'
                            ? installed.filter((g) => g.platform === p).sort(byTitle)
                            : notInstalled.filter((g) => g.platform === p);
                  const more: Partial<Filters> =
                    r.id === 'favorites'
                      ? { status: 'favorites', platforms: [] }
                      : r.id === 'mostPlayed'
                        ? { status: 'installed', sort: 'playtime', platforms: [] }
                        : { status: r.kind === 'notInstalled' ? 'notInstalled' : 'installed', platforms: p ? [p] : [] };
                  return <Row key={r.id} title={homeRowTitle(r)} games={games} onMore={() => openLibrary(more)} render={(g) => tile(g, 'card')} />;
                })}
                {favGames.length === 0 && visibleGames.length > 0 && (
                  <p className="hint muted small">{t('Dica: carrega na ☆ de um jogo, ou no menu ⋯, para o pores nos Favoritos.')}</p>
                )}
              </div>
            </>
          ) : (
            <div className="library">
              <div className="library-head">
                <h1>{t('Biblioteca')}</h1>
              </div>
              <FilterPanel
                filters={filters}
                onChange={setFilters}
                open={showFilters}
                onToggle={() => setShowFilters((v) => !v)}
                total={filtered.length}
                platformCounts={platformCounts}
                genres={genres}
              />
              {filters.platforms.length === 1 &&
                notes
                  .filter((n) => n.platform === filters.platforms[0])
                  .map((n, i) => (
                    <div key={i} className="note">{n.text}</div>
                  ))}
              {filtered.length === 0 ? (
                <div className="empty">
                  {t('Nenhum jogo corresponde aos filtros.')}{' '}
                  <button className="link" onClick={() => setFilters({ ...DEFAULT_FILTERS, view: filters.view, sort: filters.sort })}>
                    {t('Limpar filtros')}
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
          results={lib.results}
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
