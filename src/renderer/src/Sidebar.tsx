import { Game } from '../../shared/types';
import { Cover } from './GameTile';
import { AccountsIcon, HomeIcon, LibraryIcon, PlayIcon, RefreshIcon, SettingsIcon, UpdateIcon } from './icons';
import { LogoWordmark } from './Logo';
import { getLang, locale, t } from '../../shared/i18n';

export type View = 'home' | 'library' | 'updates';

export function timeAgo(when: number): string {
  const min = Math.round((Date.now() - when) / 60000);
  if (min < 60) return min <= 1 ? t('agora mesmo') : t('há {n} min', { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return t('há {n} h', { n: h });
  const d = Math.round(h / 24);
  if (d < 30) return d === 1 ? t('ontem') : t('há {n} dias', { n: d });
  return new Date(when).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}
interface Props {
  open: boolean;
  onToggle(): void;
  view: View;
  onView(v: View): void;
  libraryCount: number;
  updatesCount: number;
  /** Games played lately, newest first */
  recent: { game: Game; playedAt: number }[];
  onOpenGame(g: Game): void;
  onPlay(g: Game): void;
  scanning: boolean;
  onRescan(): void;
  onDialog(d: 'accounts' | 'settings'): void;
}

/** The left bar: logo, the three views, recently played games, and refresh / accounts / settings. */
export function Sidebar({ open, onToggle, view, onView, libraryCount, updatesCount, recent, onOpenGame, onPlay, scanning, onRescan, onDialog }: Props) {
  return (
      <nav className={`rail ${open ? 'open' : ''}`}>
        <button className="rail-top" onClick={onToggle} title={t(open ? 'Encolher barra lateral' : 'Expandir barra lateral')}>
          <LogoWordmark />
        </button>
        <button className={view === 'home' ? 'active' : ''} onClick={() => onView('home')} title={t('Início')}>
          <HomeIcon /> <span>{t('Início')}</span>
        </button>
        <button className={view === 'library' ? 'active' : ''} onClick={() => onView('library')} title={t('Biblioteca')}>
          <LibraryIcon /> <span>{t('Biblioteca')}</span>
          <em className="rail-count">{libraryCount}</em>
        </button>
        <button className={view === 'updates' ? 'active' : ''} onClick={() => onView('updates')} title={t('Atualizações')}>
          <UpdateIcon /> <span>{t('Atualizações')}</span>
          {updatesCount > 0 && <b className="rail-badge">{updatesCount}</b>}
          {updatesCount > 0 && <em className="rail-count">{updatesCount}</em>}
        </button>
        {recent.length > 0 && (
          <div className="rail-recent">
            <div className="rail-section">{t('Jogados Recentemente')}</div>
            <div className="recent-list">
              {recent.map(({ game: g, playedAt }) => (
                // The cover plays the game; the name opens its details
                <div key={g.id} className="recent-item">
                  <button className="recent-play" title={t('Jogar {title}', { title: g.title })} aria-label={t('Jogar {title}', { title: g.title })} onClick={() => onPlay(g)}>
                    <Cover game={g} className="recent-cover" />
                    <PlayIcon className="recent-play-icon" width={16} height={16} />
                  </button>
                  <button className="recent-text" title={t('Detalhes de {title}', { title: g.title })} onClick={() => onOpenGame(g)}>
                    <span className="recent-title">{g.title}</span>
                    <span className="recent-when">{timeAgo(playedAt)}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="rail-spacer" />
        <button onClick={onRescan} disabled={scanning} title={t('Atualizar biblioteca')} className={scanning ? 'spinning' : ''}>
          <RefreshIcon /> <span>{scanning ? t('A atualizar…') : getLang() === 'en' ? 'Refresh' : 'Atualizar'}</span>
        </button>
        <button onClick={() => onDialog('accounts')} title={t('Contas')}>
          <AccountsIcon /> <span>{t('Contas')}</span>
        </button>
        <button onClick={() => onDialog('settings')} title={t('Definições')}>
          <SettingsIcon /> <span>{t('Definições')}</span>
        </button>
      </nav>
  );
}
