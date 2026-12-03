import { useState } from 'react';
import { Game, PLATFORM_LABELS } from '../../shared/types';

function initials(t: string): string {
  return t
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

function hue(t: string): number {
  let h = 0;
  for (const c of t) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

function formatHours(min?: number): string | null {
  if (!min) return null;
  return min < 60 ? `${min} min` : `${(min / 60).toFixed(min < 600 ? 1 : 0)} h`;
}

function formatSize(b?: number): string | null {
  if (!b) return null;
  return b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : `${Math.round(b / 1e6)} MB`;
}

interface Props {
  game: Game;
  favorite: boolean;
  hidden: boolean;
  onRun(which: 'launch' | 'install' | 'folder'): void;
  onToggleFavorite(): void;
  onToggleHidden(): void;
}

export function GameCard({ game, favorite, hidden, onRun, onToggleFavorite, onToggleHidden }: Props) {
  const [imgOk, setImgOk] = useState(true);
  const [menu, setMenu] = useState(false);
  const meta = [formatHours(game.playtimeMinutes), formatSize(game.sizeBytes)].filter(Boolean).join(' · ');

  return (
    <article className={`card ${game.installed ? '' : 'not-installed'}`} onMouseLeave={() => setMenu(false)}>
      <div className="cover" onDoubleClick={() => onRun(game.installed ? 'launch' : 'install')}>
        {game.coverUrl && imgOk ? (
          <img src={game.coverUrl} alt="" loading="lazy" onError={() => setImgOk(false)} />
        ) : (
          <div className="placeholder" style={{ background: `linear-gradient(160deg, hsl(${hue(game.title)} 45% 32%), hsl(${(hue(game.title) + 60) % 360} 45% 16%))` }}>
            <span>{initials(game.title)}</span>
            <small>{game.title}</small>
          </div>
        )}
        <span className={`badge ${game.platform}`}>{PLATFORM_LABELS[game.platform]}</span>
        <button className={`fav ${favorite ? 'on' : ''}`} title="Favorito" onClick={onToggleFavorite}>
          {favorite ? '★' : '☆'}
        </button>
      </div>
      <div className="info">
        <div className="title" title={game.title}>{game.title}</div>
        <div className="muted small">{game.installed ? 'Instalado' : 'Não instalado'}{meta ? ` · ${meta}` : ''}</div>
        <div className="actions">
          {game.installed ? (
            <button className="primary" onClick={() => onRun('launch')} disabled={!game.launch}>Jogar</button>
          ) : (
            <button className="secondary" onClick={() => onRun('install')} disabled={!game.install}>Instalar</button>
          )}
          <button className="icon" onClick={() => setMenu((v) => !v)} title="Mais">⋯</button>
          {menu && (
            <div className="menu" onClick={() => setMenu(false)}>
              {game.installPath && game.installed && <button onClick={() => onRun('folder')}>Abrir pasta</button>}
              {game.install && game.installed && <button onClick={() => onRun('install')}>Abrir no launcher</button>}
              <button onClick={onToggleHidden}>{hidden ? 'Mostrar na biblioteca' : 'Ocultar'}</button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
