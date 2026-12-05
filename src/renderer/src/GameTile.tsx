import { launcherPage } from '../../shared/launcherPage';
import type React from 'react';
import { useEffect, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { Game, PLATFORM_LABELS } from '../../shared/types';
import { locale, t } from '../../shared/i18n';
import { DownloadIcon, MoreIcon, PlayIcon, StarIcon, UpdateIcon } from './icons';
import { hasPendingUpdate } from './updates';
import type { ViewMode } from './filters';

export type RunKind = 'launch' | 'install' | 'folder' | 'verify' | 'uninstall' | 'page';

export interface TileProps {
  game: Game;
  favorite: boolean;
  hidden: boolean;
  /** 'card' is the store-style card used in the Início rows */
  view?: ViewMode | 'card';
  onRun(which: RunKind): void;
  onToggleFavorite(): void;
  onToggleHidden(): void;
  /** Opens the game's details */
  onOpen(): void;
}

export function initials(t: string): string {
  return t
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

export function hue(t: string): number {
  let h = 0;
  for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export function formatHours(min?: number): string | null {
  if (!min) return null;
  const h = min / 60;
  return min < 60 ? `${min} min` : `${h.toLocaleString(locale(), { maximumFractionDigits: min < 600 ? 1 : 0, minimumFractionDigits: min < 600 ? 1 : 0 })} h`;
}

export function formatSize(b?: number): string | null {
  if (!b) return null;
  return b > 1e9 ? `${(b / 1e9).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB` : `${Math.round(b / 1e6)} MB`;
}

export function Cover({ game, className }: { game: Game; className?: string }) {
  const sources = [game.coverUrl, ...(game.coverFallbacks ?? [])].filter((u): u is string => !!u);
  const key = sources.join('|');
  const [i, setI] = useState(0);
  const [fit, setFit] = useState(false);
  useEffect(() => {
    setI(0);
    setFit(false);
  }, [key]);
  // A wide picture (e.g. a logo from Wikipedia) in a tall box is shown whole instead of cropped
  const onLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    const box = img.clientWidth / Math.max(1, img.clientHeight);
    const pic = img.naturalWidth / Math.max(1, img.naturalHeight);
    setFit(box > 0 && pic / box > 1.3);
  };
  if (i < sources.length)
    return (
      <img
        className={`${className ?? ''}${fit ? ' fit' : ''}`}
        src={sources[i]}
        alt=""
        loading="lazy"
        draggable={false}
        onLoad={onLoad}
        onError={() => setI((n) => n + 1)}
      />
    );
  const h = hue(game.title);
  return (
    <div className={`placeholder ${className ?? ''}`} style={{ background: `linear-gradient(160deg, hsl(${h} 40% 30%), hsl(${(h + 60) % 360} 45% 12%))` }}>
      <span>{initials(game.title)}</span>
      <small>{game.title}</small>
    </div>
  );
}

function TileMenu({ game, favorite, hidden, onRun, onToggleFavorite, onToggleHidden, onOpen, close, anchor }: TileProps & { close(): void; anchor: DOMRect | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    const onScroll = () => close();
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('wheel', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      window.removeEventListener('wheel', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [close]);
  // Rendered on <body> with a fixed position so rows and grids never clip it
  useLayoutEffect(() => {
    if (!ref.current || !anchor) return;
    const { width, height } = ref.current.getBoundingClientRect();
    const left = Math.min(Math.max(8, anchor.right - width), window.innerWidth - width - 8);
    const below = anchor.bottom + 6;
    const top = below + height < window.innerHeight - 8 ? below : Math.max(8, anchor.top - height - 6);
    setPos({ left, top });
  }, [anchor]);
  const item = (label: string, fn: () => void, className?: string) => (
    <button
      className={className}
      onClick={(e) => {
        e.stopPropagation();
        fn();
        close();
      }}
    >
      {t(label)}
    </button>
  );
  return createPortal(
    <div
      className="menu"
      ref={ref}
      style={{ position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? -9999, right: 'auto', bottom: 'auto' }}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {game.installed ? item('Jogar', () => onRun('launch')) : game.install && item('Instalar', () => onRun('install'))}
      {item('Ver detalhes', onOpen)}
      {item(favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos', onToggleFavorite)}
      {game.installed && game.installPath && item('Abrir pasta do jogo', () => onRun('folder'))}
      {(launcherPage(game) || (game.installed && game.install)) && item('Abrir no launcher', () => onRun('page'))}
      {game.installed && game.verifyAction && item('Verificar ficheiros', () => onRun('verify'))}
      {item(hidden ? 'Mostrar na biblioteca' : 'Ocultar jogo', onToggleHidden)}
      {game.installed && game.uninstallAction && item('Desinstalar…', () => onRun('uninstall'), 'danger')}
    </div>,
    document.body
  );
}

export function GameTile(props: TileProps) {
  const { game, favorite, view = 'grid', onRun, onToggleFavorite, onOpen } = props;
  const pending = hasPendingUpdate(game);
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  const [menu, setMenuAnchor] = useState<DOMRect | null>(null);
  const toggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setMenuAnchor((m) => (m ? null : r));
  };
  const closeMenu = () => setMenuAnchor(null);
  const primary = () => onRun(game.installed ? 'launch' : 'install');
  const meta = [t(PLATFORM_LABELS[game.platform]), formatHours(game.playtimeMinutes), formatSize(game.sizeBytes)]
    .filter(Boolean)
    .join(' · ');

  if (view === 'card') {
    const detail = [formatHours(game.playtimeMinutes), formatSize(game.sizeBytes)].filter(Boolean).join(' · ') || t('Instalado');
    return (
      <div
        className={`card ${game.installed ? '' : 'not-installed'} ${menu ? 'menu-open' : ''}`}
        tabIndex={0}
        onClick={onOpen}
        onDoubleClick={primary}
        onKeyDown={(e) => e.key === 'Enter' && onOpen()}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuAnchor(new DOMRect(e.clientX, e.clientY, 0, 0));
        }}
      >
        <div className="card-art">
          <Cover game={game} />
          <button
            className={`card-fav ${favorite ? 'on' : ''}`}
            title={t(favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos')}
            aria-pressed={favorite}
            onClick={stop(onToggleFavorite)}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <StarIcon filled={favorite} width={16} height={16} />
          </button>
          <div className="card-badges">
            <span className={`card-badge ${game.platform}`}>{t(PLATFORM_LABELS[game.platform])}</span>
            {pending && <span className="card-badge upd"><UpdateIcon width={12} height={12} /> {t('Atualização')}</span>}
          </div>
          <button
            className={`card-play ${game.installed ? 'btn-play' : 'btn-install'}`}
            title={t(game.installed ? 'Jogar' : 'Instalar')}
            onClick={stop(primary)}
            onDoubleClick={(e) => e.stopPropagation()}
            disabled={!(game.installed ? game.launch : game.install)}
          >
            {game.installed ? <PlayIcon width={18} /> : <DownloadIcon width={18} />}
          </button>
        </div>
        <div className="card-info">
          <button className="card-more" title={t('Mais opções')} onClick={toggleMenu} onDoubleClick={(e) => e.stopPropagation()}>
            <MoreIcon width={16} height={16} />
          </button>
          <div className="card-title">{game.title}</div>
          <div className="card-sub">{t((game.genres ?? [])[0] ?? PLATFORM_LABELS[game.platform])}</div>
          {game.installed ? (
            <div className="card-detail">{detail}</div>
          ) : (
            <button
              className="card-detail card-install"
              title={t('Abrir a instalação')}
              onClick={stop(primary)}
              onDoubleClick={(e) => e.stopPropagation()}
              disabled={!game.install}
            >
              <DownloadIcon width={14} height={14} /> Instalar
            </button>
          )}
        </div>
        {menu && <TileMenu {...props} anchor={menu} close={closeMenu} />}
      </div>
    );
  }

  if (view === 'list') {
    return (
      <div className={`list-row clickable ${game.installed ? '' : 'not-installed'}`} onClick={onOpen} onDoubleClick={primary}>
        <Cover game={game} className="list-cover" />
        <div className="grow">
          <div className="title">{game.title}</div>
          <div className="muted small">{meta}</div>
        </div>
        <span className={`status ${pending ? 'upd' : game.installed ? 'on' : ''}`}>{t(pending ? 'Atualização' : game.installed ? 'Instalado' : 'Por instalar')}</span>
        <button className={`icon-btn ${favorite ? 'fav-on' : ''}`} title={t(favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos')} onClick={stop(onToggleFavorite)}>
          <StarIcon filled={favorite} />
        </button>
        <button className={game.installed ? 'btn-play' : 'btn-install'} onClick={stop(primary)} disabled={!(game.installed ? game.launch : game.install)}>
          {game.installed ? <PlayIcon width={16} /> : <DownloadIcon width={16} />}
          {t(game.installed ? 'Jogar' : 'Instalar')}
        </button>
        <div className="menu-anchor" onClick={(e) => e.stopPropagation()}>
          <button className="icon-btn" title={t('Mais opções')} onClick={toggleMenu}>
            <MoreIcon />
          </button>
          {menu && <TileMenu {...props} anchor={menu} close={closeMenu} />}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`tile ${view} ${game.installed ? '' : 'not-installed'} ${menu ? 'menu-open' : ''}`}
      tabIndex={0}
      onClick={onOpen}
      onDoubleClick={primary}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenuAnchor(new DOMRect(e.clientX, e.clientY, 0, 0));
      }}
    >
      <div className="tile-art">
        <Cover game={game} />
        {favorite && <span className="tile-fav" title={t('Favorito')}><StarIcon filled width={16} height={16} /></span>}
        {!game.installed && (
          <button
            className="tile-dl"
            title={t('Instalar')}
            aria-label={t('Instalar {title}', { title: game.title })}
            onClick={stop(primary)}
            onDoubleClick={(e) => e.stopPropagation()}
            disabled={!game.install}
          >
            <DownloadIcon width={16} height={16} />
          </button>
        )}
        {pending && <span className="tile-upd" title={t('Atualização disponível')}><UpdateIcon width={13} height={13} /> {t('Atualização')}</span>}
        <span className={`tile-platform ${game.platform}`}>{t(PLATFORM_LABELS[game.platform])}</span>
        <div className="tile-overlay">
          <div className="tile-title">{game.title}</div>
          <div className="tile-actions" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            {/* In the grid the download badge already says it's not installed: no Instalar bar at the bottom */}
            {game.installed ? (
              <button className="btn-play" onClick={primary} disabled={!game.launch}>
                <PlayIcon width={15} />
                {t('Jogar')}
              </button>
            ) : (
              <span className="grow" />
            )}
            <button className={`icon-btn ${favorite ? 'fav-on' : ''}`} title={t(favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos')} onClick={onToggleFavorite}>
              <StarIcon filled={favorite} width={18} height={18} />
            </button>
            <button className="icon-btn" title={t('Mais opções')} onClick={toggleMenu}>
              <MoreIcon />
            </button>
          </div>
        </div>
        {menu && <TileMenu {...props} anchor={menu} close={closeMenu} />}
      </div>
      {view === 'grid' && (
        <div className="tile-caption">
          <div className="title">{game.title}</div>
          <div className="muted small">{game.installed ? meta : t('Por instalar · {platform}', { platform: t(PLATFORM_LABELS[game.platform]) })}</div>
        </div>
      )}
    </div>
  );
}
