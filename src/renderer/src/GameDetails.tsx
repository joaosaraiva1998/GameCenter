import { launcherPage } from '../../shared/launcherPage';
import { useEffect, useState } from 'react';
import { Game, PLATFORM_LABELS } from '../../shared/types';
import { DownloadIcon, PlayIcon, StarIcon, UpdateIcon } from './icons';
import { Cover, formatHours, formatSize } from './GameTile';
import { hasPendingUpdate, updateLabel } from './updates';
import { missingInfo } from './missingInfo';
import { locale, t } from '../../shared/i18n';

export type DetailAction = 'launch' | 'install' | 'folder' | 'update' | 'verify' | 'uninstall' | 'page';

interface Props {
  game: Game;
  favorite: boolean;
  hidden: boolean;
  onClose(): void;
  onRun(a: DetailAction): void;
  onToggleFavorite(): void;
  onToggleHidden(): void;
}

function fmtDate(iso?: string): string | null {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
}

export function GameDetails({ game, favorite, hidden, onClose, onRun, onToggleFavorite, onToggleHidden }: Props) {
  const [heroOk, setHeroOk] = useState(true);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const pending = hasPendingUpdate(game);
  const missing = missingInfo(game);
  const u = game.update;
  const bg = heroOk && game.heroUrl ? game.heroUrl : game.coverUrl;

  const facts: [string, string | null | undefined][] = [
    ['Plataforma', t(PLATFORM_LABELS[game.platform])],
    ['Estado', t(game.installed ? 'Instalado' : 'Não instalado')],
    ['Atualizações', game.installed ? updateLabel(game) : null],
    ['Versão instalada', u?.installedVersion],
    ['Versão mais recente', pending ? u?.latestVersion : null],
    ['Por descarregar', pending ? formatSize(u?.remainingBytes) : null],
    ['Última atualização', fmtDate(u?.lastUpdated)],
    ['Tamanho no disco', formatSize(game.sizeBytes)],
    ['Tempo de jogo', formatHours(game.playtimeMinutes)],
    ['Pasta', game.installed ? game.installPath : null]
  ];

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="details">
        <div className="details-hero">
          {bg && <img className={bg === game.coverUrl ? 'blur' : ''} src={bg} alt="" onError={() => setHeroOk(false)} />}
          <div className="hero-shade" />
          <button className="icon-btn details-close" onClick={onClose} aria-label={t('Fechar')}>✕</button>
          <div className="details-head">
            <Cover game={game} className="details-cover" />
            <div>
              <div className="hero-kicker">{t(PLATFORM_LABELS[game.platform])}</div>
              <h1>{game.title}</h1>
              {!!game.genres?.length && (
                <div className="genres-line">
                  {game.genres.map((x) => (
                    <span key={x} className="genre-tag">{t(x)}</span>
                  ))}
                </div>
              )}
              {pending && (
                <div className={`update-pill ${u?.status}`}>
                  <UpdateIcon width={14} /> {updateLabel(game)}
                  {u?.remainingBytes ? ` · ${formatSize(u.remainingBytes)}` : ''}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="details-actions">
          {game.installed ? (
            <button className="btn-play big" onClick={() => onRun('launch')} disabled={!game.launch}>
              <PlayIcon width={18} /> {t('Jogar')}
            </button>
          ) : (
            <button className="btn-install big" onClick={() => onRun('install')} disabled={!game.install}>
              <DownloadIcon width={18} /> {t('Instalar')}
            </button>
          )}
          {game.installed && game.updateAction && (
            <button className={`big ${pending ? 'btn-update' : 'btn-ghost'}`} onClick={() => onRun('update')}>
              <UpdateIcon width={18} /> {t(pending ? (game.platform === 'steam' ? 'Atualizar agora' : 'Atualizar') : 'Procurar atualizações')}
            </button>
          )}
          <button className={`btn-ghost big ${favorite ? 'fav-on' : ''}`} onClick={onToggleFavorite}>
            <StarIcon filled={favorite} width={18} height={18} /> {t(favorite ? 'Favorito' : 'Adicionar aos favoritos')}
          </button>
        </div>

        <div className="details-body">
          <dl className="facts">
            {facts
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <div key={k}>
                  <dt>{t(k)}</dt>
                  {k === 'Pasta' ? (
                    // Paths break only after a "\", never in the middle of a folder name
                    <dd className="path" title={v!}>
                      {v!.split(/(?<=[\\/])/).map((part, i) => (
                        <span key={i}>
                          {part}
                          <wbr />
                        </span>
                      ))}
                    </dd>
                  ) : (
                    <dd>{v}</dd>
                  )}
                </div>
              ))}
          </dl>
          <div className="details-links">
            {game.installed && game.installPath && <button className="btn-ghost" onClick={() => onRun('folder')}>{t('Abrir pasta do jogo')}</button>}
            {(launcherPage(game) || (game.installed && game.install)) && <button className="btn-ghost" onClick={() => onRun('page')}>{t('Abrir no launcher')}</button>}
            {game.verifyAction && <button className="btn-ghost" onClick={() => onRun('verify')}>{t('Verificar ficheiros')}</button>}
            <button className="btn-ghost" onClick={onToggleHidden}>{t(hidden ? 'Mostrar na biblioteca' : 'Ocultar jogo')}</button>
            {game.installed && game.uninstallAction && (
              <button className="btn-ghost danger" onClick={() => onRun('uninstall')}>
                {t('Desinstalar…')}
              </button>
            )}
          </div>
          {game.installed && u?.status === 'unknown' && (
            <p className="muted small">
              {t(
                game.platform === 'epic'
                  ? 'Liga a conta Epic em Contas para eu comparar com a versão mais recente. "Procurar atualizações" abre o jogo pela Epic, que aplica atualizações antes de o iniciar.'
                  : 'Esta plataforma não indica se há atualizações.'
              )}
            </p>
          )}
          {game.platform === 'steam' && pending && (
            <p className="muted small">
              {t('A Steam não deixa outras apps iniciar atualizações diretamente. "Atualizar agora" põe o jogo em prioridade alta e reinicia a Steam, que começa logo a transferir.')}
            </p>
          )}
          {missing.length > 0 && (
            <div className="missing-info">
              <h4>{t('Porque falta informação')}</h4>
              <ul>
                {missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
