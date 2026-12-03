import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Game, PLATFORM_LABELS } from '../../shared/types';
import { DownloadIcon, MoreIcon, PlayIcon, StarIcon, UpdateIcon } from './icons';
import { hasPendingUpdate } from './updates';
import type { ViewMode } from './filters';

export type RunKind = 'launch' | 'install' | 'folder';

export interface TileProps {
  game: Game;
  favorite: boolean;
  hidden: boolean;
  view?: ViewMode;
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
  return min < 60 ? `${min} min` : `${(min / 60).toFixed(min < 600 ? 1 : 0)} h`;
}

export function formatSize(b?: number): string | null {
  if (!b) return null;
  return b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`;
}

export function Cover({ game, className }: { game: Game; className?: string }) {
  const [ok, setOk] = useState(true);
  useEffect(() => setOk(true), [game.coverUrl]);
  if (game.coverUrl && ok)
    return <img className={className} src={game.coverUrl} alt="" loading="lazy" draggable={false} onError={() => setOk(false)} />;
  const h = hue(game.title);
  return (
    <div className={`placeholder ${className ?? ''}`} style={{ background: `linear-gradient(160deg, hsl(${h} 40% 30%), hsl(${(h + 60) % 360} 45% 12%))` }}>
      <span>{initials(game.title)}</span>
      <small>{game.title}</small>
    </div>
  );
}

function TileMenu({ game, favorite, hidden, onRun, onToggleFavorite, onToggleHidden, onOpen, close }: TileProps & { close(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close();
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [close]);
  const item = (label: string, fn: () => void) => (
    <button
      onClick={(e) => {
        e.stopPropagation();
        fn();
        close();
      }}
    >
      {label}
    </button>
  );
  return (
    <div className="menu" ref={ref}>
      {game.installed ? item('Jogar', () => onRun('launch')) : game.install && item('Instalar', () => onRun('install'))}
      {item('Ver detalhes', onOpen)}
      {item(favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos', onToggleFavorite)}
      {game.installed && game.installPath && item('Abrir pasta do jogo', () => onRun('folder'))}
      {game.installed && game.install && item('Abrir no launcher', () => onRun('install'))}
      {item(hidden ? 'Mostrar na biblioteca' : 'Ocultar jogo', onToggleHidden)}
    </div>
  );
}

export function GameTile(props: TileProps) {
  const { game, favorite, view = 'grid', onRun, onToggleFavorite, onOpen } = props;
  const pending = hasPendingUpdate(game);
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };
  const [menu, setMenu] = useState(false);
  const primary = () => onRun(game.installed ? 'launch' : 'install');
  const meta = [PLATFORM_LABELS[game.platform], formatHours(game.playtimeMinutes), formatSize(game.sizeBytes)]
    .filter(Boolean)
    .join(' · ');

  if (view === 'list') {
    return (
      <div className={`list-row clickable ${game.installed ? '' : 'not-installed'}`} onClick={onOpen} onDoubleClick={primary}>
        <Cover game={game} className="list-cover" />
        <div className="grow">
          <div className="title">{game.title}</div>
          <div className="muted small">{meta}</div>
        </div>
        <span className={`status ${pending ? 'upd' : game.installed ? 'on' : ''}`}>{pending ? 'Atualização' : game.installed ? 'Instalado' : 'Por instalar'}</span>
        <button className={`icon-btn ${favorite ? 'fav-on' : ''}`} title={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} onClick={stop(onToggleFavorite)}>
          <StarIcon filled={favorite} />
        </button>
        <button className={game.installed ? 'btn-play' : 'btn-install'} onClick={stop(primary)} disabled={!(game.installed ? game.launch : game.install)}>
          {game.installed ? <PlayIcon width={16} /> : <DownloadIcon width={16} />}
          {game.installed ? 'Jogar' : 'Instalar'}
        </button>
        <div className="menu-anchor" onClick={(e) => e.stopPropagation()}>
          <button className="icon-btn" title="Mais opções" onClick={() => setMenu((v) => !v)}>
            <MoreIcon />
          </button>
          {menu && <TileMenu {...props} close={() => setMenu(false)} />}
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
        setMenu(true);
      }}
    >
      <div className="tile-art">
        <Cover game={game} />
        {favorite && <span className="tile-fav" title="Favorito"><StarIcon filled width={16} height={16} /></span>}
        {!game.installed && <span className="tile-dl" title="Não instalado"><DownloadIcon width={16} height={16} /></span>}
        {pending && <span className="tile-upd" title="Atualização disponível"><UpdateIcon width={13} height={13} /> Atualização</span>}
        <span className={`tile-platform ${game.platform}`}>{PLATFORM_LABELS[game.platform]}</span>
        <div className="tile-overlay">
          <div className="tile-title">{game.title}</div>
          <div className="tile-actions" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <button className={game.installed ? 'btn-play' : 'btn-install'} onClick={primary} disabled={!(game.installed ? game.launch : game.install)}>
              {game.installed ? <PlayIcon width={15} /> : <DownloadIcon width={15} />}
              {game.installed ? 'Jogar' : 'Instalar'}
            </button>
            <button className={`icon-btn ${favorite ? 'fav-on' : ''}`} title={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} onClick={onToggleFavorite}>
              <StarIcon filled={favorite} width={18} height={18} />
            </button>
            <button className="icon-btn" title="Mais opções" onClick={() => setMenu((v) => !v)}>
              <MoreIcon />
            </button>
          </div>
        </div>
        {menu && (
          <div onClick={(e) => e.stopPropagation()}>
            <TileMenu {...props} close={() => setMenu(false)} />
          </div>
        )}
      </div>
      {view === 'grid' && (
        <div className="tile-caption">
          <div className="title">{game.title}</div>
          <div className="muted small">{game.installed ? meta : `Por instalar · ${PLATFORM_LABELS[game.platform]}`}</div>
        </div>
      )}
    </div>
  );
}
