import { useCallback, useEffect, useMemo, useState } from 'react';
import { Game, LibrarySnapshot, PLATFORM_LABELS, PlatformId, Settings } from '../../shared/types';
import { SettingsDialog } from './SettingsDialog';
import { GameCard } from './GameCard';
import { AccountsDialog } from './AccountsDialog';

type StatusFilter = 'all' | 'installed' | 'notInstalled' | 'favorites';
type SortKey = 'title' | 'platform' | 'playtime';

const PLATFORM_ORDER: PlatformId[] = ['steam', 'epic', 'gog', 'xbox', 'ea', 'ubisoft', 'battlenet', 'manual'];

export function App() {
  const [lib, setLib] = useState<LibrarySnapshot>({ scannedAt: null, results: [] });
  const [settings, setSettings] = useState<Settings | null>(null);
  const [scanning, setScanning] = useState(false);
  const [platform, setPlatform] = useState<PlatformId | 'all'>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortKey>('title');
  const [query, setQuery] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showAccounts, setShowAccounts] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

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
      const cached = await window.gameCenter.getLibrary();
      setLib(cached);
      rescan();
    })();
  }, [rescan]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const allGames = useMemo(() => lib.results.flatMap((r) => r.games), [lib]);
  const fav = useMemo(() => new Set(settings?.favorites ?? []), [settings]);
  const hidden = useMemo(() => new Set(settings?.hidden ?? []), [settings]);

  const counts = useMemo(() => {
    const c: Partial<Record<PlatformId, number>> = {};
    for (const g of allGames) if (!hidden.has(g.id)) c[g.platform] = (c[g.platform] ?? 0) + 1;
    return c;
  }, [allGames, hidden]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allGames.filter(
      (g) =>
        (showHidden ? hidden.has(g.id) : !hidden.has(g.id)) &&
        (platform === 'all' || g.platform === platform) &&
        (status === 'all' ||
          (status === 'installed' && g.installed) ||
          (status === 'notInstalled' && !g.installed) ||
          (status === 'favorites' && fav.has(g.id))) &&
        (!q || g.title.toLowerCase().includes(q))
    );
    const byTitle = (a: Game, b: Game) => a.title.localeCompare(b.title, 'pt', { sensitivity: 'base' });
    return list.sort((a, b) => {
      const fa = fav.has(a.id) ? 0 : 1;
      const fb = fav.has(b.id) ? 0 : 1;
      if (fa !== fb) return fa - fb;
      if (sort === 'platform') return a.platform.localeCompare(b.platform) || byTitle(a, b);
      if (sort === 'playtime') return (b.playtimeMinutes ?? 0) - (a.playtimeMinutes ?? 0) || byTitle(a, b);
      return byTitle(a, b);
    });
  }, [allGames, platform, status, query, sort, fav, hidden, showHidden]);

  const updateSettings = async (next: Settings) => setSettings(await window.gameCenter.saveSettings(next));

  const toggleIn = (key: 'favorites' | 'hidden', id: string) => {
    if (!settings) return;
    const set = new Set(settings[key]);
    set.has(id) ? set.delete(id) : set.add(id);
    updateSettings({ ...settings, [key]: [...set] });
  };

  const run = async (g: Game, which: 'launch' | 'install' | 'folder') => {
    const action =
      which === 'folder' ? (g.installPath ? { kind: 'folder' as const, path: g.installPath } : undefined) : g[which];
    if (!action) return setToast('Esta ação não está disponível para este jogo.');
    const r = await window.gameCenter.run(action);
    setToast(r.ok ? `${which === 'install' ? 'A abrir instalação de' : which === 'folder' ? 'A abrir pasta de' : 'A iniciar'} ${g.title}…` : `Erro: ${r.error}`);
  };

  const libraryGames = allGames.filter((g) => !hidden.has(g.id));
  const installedCount = libraryGames.filter((g) => g.installed).length;
  const issues = lib.results.filter((r) => !r.ok || (r.notes?.length ?? 0) > 0);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="logo">◆</span> Game Center
        </div>
        <nav>
          <button className={platform === 'all' ? 'active' : ''} onClick={() => setPlatform('all')}>
            Todos <span className="count">{libraryGames.length}</span>
          </button>
          {PLATFORM_ORDER.filter((p) => counts[p]).map((p) => (
            <button key={p} className={platform === p ? 'active' : ''} onClick={() => setPlatform(p)}>
              <span className={`dot ${p}`} /> {PLATFORM_LABELS[p]} <span className="count">{counts[p]}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="muted small">
            {installedCount} instalados de {libraryGames.length}
          </div>
          <div className="muted small">
            {scanning ? 'A procurar jogos…' : lib.scannedAt ? `Atualizado ${new Date(lib.scannedAt).toLocaleString('pt-PT')}` : ''}
          </div>
          <button className="ghost" onClick={() => setShowHidden((v) => !v)}>
            {showHidden ? 'Voltar à biblioteca' : `Jogos ocultos (${hidden.size})`}
          </button>
          <button className="ghost" onClick={() => setShowAccounts(true)}>Contas</button>
          <button className="ghost" onClick={() => setShowSettings(true)}>Definições</button>
        </div>
      </aside>

      <main>
        <header className="toolbar">
          <input
            className="search"
            placeholder="Pesquisar jogos…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="segmented">
            {(
              [
                ['all', 'Todos'],
                ['installed', 'Instalados'],
                ['notInstalled', 'Por instalar'],
                ['favorites', 'Favoritos']
              ] as [StatusFilter, string][]
            ).map(([k, l]) => (
              <button key={k} className={status === k ? 'active' : ''} onClick={() => setStatus(k)}>
                {l}
              </button>
            ))}
          </div>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="title">Nome</option>
            <option value="platform">Plataforma</option>
            <option value="playtime">Tempo de jogo</option>
          </select>
          <button className="primary" onClick={rescan} disabled={scanning}>
            {scanning ? 'A atualizar…' : 'Atualizar'}
          </button>
        </header>

        {issues.length > 0 && platform !== 'all' && (
          <div className="notes">
            {issues
              .filter((r) => r.platform === platform)
              .flatMap((r) => [...(r.notes ?? []), ...(r.error ? [`Erro: ${r.error}`] : [])])
              .map((n, i) => (
                <div key={i}>{n}</div>
              ))}
          </div>
        )}

        {visible.length === 0 ? (
          <div className="empty">
            {scanning
              ? 'A procurar jogos nas tuas plataformas…'
              : allGames.length === 0
                ? 'Ainda não encontrei jogos. Carrega em Atualizar ou adiciona jogos nas Definições.'
                : 'Nenhum jogo corresponde aos filtros.'}
          </div>
        ) : (
          <section className="grid">
            {visible.map((g) => (
              <GameCard
                key={g.id}
                game={g}
                favorite={fav.has(g.id)}
                hidden={hidden.has(g.id)}
                onRun={(w) => run(g, w)}
                onToggleFavorite={() => toggleIn('favorites', g.id)}
                onToggleHidden={() => toggleIn('hidden', g.id)}
              />
            ))}
          </section>
        )}
      </main>

      {showSettings && settings && (
        <SettingsDialog
          settings={settings}
          results={lib.results}
          onClose={() => setShowSettings(false)}
          onSave={async (s) => {
            await updateSettings(s);
            setShowSettings(false);
            rescan();
          }}
        />
      )}
      {showAccounts && settings && (
        <AccountsDialog
          settings={settings}
          onClose={() => setShowAccounts(false)}
          onChanged={async (next) => {
            if (next) await updateSettings(next);
            rescan();
          }}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
