import { useState } from 'react';
import { Game, PLATFORM_LABELS } from '../../shared/types';
import { DownloadIcon, PlayIcon, StarIcon } from './icons';
import { t } from '../../shared/i18n';
import { formatHours, formatSize, RunKind } from './GameTile';

interface Props {
  game: Game;
  favorite: boolean;
  onRun(which: RunKind): void;
  onToggleFavorite(): void;
}

export function Hero({ game, favorite, onRun, onToggleFavorite }: Props) {
  const [heroOk, setHeroOk] = useState(true);
  const bg = heroOk && game.heroUrl ? game.heroUrl : game.coverUrl;
  const meta = [t(PLATFORM_LABELS[game.platform]), formatHours(game.playtimeMinutes) && t('{time} jogadas', { time: formatHours(game.playtimeMinutes) }), formatSize(game.sizeBytes)]
    .filter(Boolean)
    .join(' · ');
  return (
    <section className="hero" key={game.id}>
      {bg && <img className={`hero-bg ${bg === game.coverUrl ? 'blur' : ''}`} src={bg} alt="" onError={() => setHeroOk(false)} />}
      <div className="hero-shade" />
      <div className="hero-content">
        <div className="hero-kicker">{t(game.installed ? 'Pronto a jogar' : 'Na tua biblioteca')}</div>
        <h1>{game.title}</h1>
        <div className="hero-meta">{meta}</div>
        <div className="hero-actions">
          <button className={game.installed ? 'btn-play big' : 'btn-install big'} onClick={() => onRun(game.installed ? 'launch' : 'install')}>
            {game.installed ? <PlayIcon width={18} /> : <DownloadIcon width={18} />}
            {t(game.installed ? 'Jogar' : 'Instalar')}
          </button>
          <button className={`btn-ghost big ${favorite ? 'fav-on' : ''}`} onClick={onToggleFavorite}>
            <StarIcon filled={favorite} width={18} height={18} />
            {t(favorite ? 'Favorito' : 'Adicionar aos favoritos')}
          </button>
        </div>
      </div>
    </section>
  );
}
