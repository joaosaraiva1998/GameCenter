import { Game, PLATFORM_LABELS } from '../../shared/types';
import { PlayIcon, UpdateIcon } from './icons';
import { Cover, formatSize } from './GameTile';
import { hasPendingUpdate, updateLabel } from './updates';
import { locale, t } from '../../shared/i18n';

interface Props {
  games: Game[];
  onOpen(g: Game): void;
  onUpdate(g: Game): void;
  onLaunch(g: Game): void;
  onOpenSteamDownloads(): void;
  onSteamKeepUpdated(): void;
}

function UpdateRow({ g, onOpen, onUpdate, onLaunch }: { g: Game } & Omit<Props, 'games' | 'onOpenSteamDownloads' | 'onSteamKeepUpdated'>) {
  const u = g.update;
  const pending = hasPendingUpdate(g);
  return (
    <div className="list-row clickable" onClick={() => onOpen(g)}>
      <Cover game={g} className="list-cover" />
      <div className="grow">
        <div className="title">{g.title}</div>
        <div className="muted small">
          {t(PLATFORM_LABELS[g.platform])}
          {u?.installedVersion ? ` · ${u.installedVersion}` : ''}
          {pending && u?.latestVersion ? ` → ${u.latestVersion}` : ''}
        </div>
        {pending && u?.progress !== undefined && (
          <div className="progress"><span style={{ width: `${Math.round(u.progress * 100)}%` }} /></div>
        )}
      </div>
      <span className={`update-pill ${u?.status ?? 'unknown'}`}>
        {updateLabel(g)}
        {pending && u?.remainingBytes ? ` · ${formatSize(u.remainingBytes)}` : ''}
      </span>
      <div className="row" onClick={(e) => e.stopPropagation()}>
        {g.updateAction && (pending || u?.status === 'unknown') && (
          <button className={pending ? 'btn-update' : 'btn-ghost'} onClick={() => onUpdate(g)}>
            <UpdateIcon width={16} /> {t(pending ? 'Atualizar' : 'Abrir no launcher')}
          </button>
        )}
        <button className="btn-play" onClick={() => onLaunch(g)} disabled={!g.launch}>
          <PlayIcon width={16} /> {t('Jogar')}
        </button>
      </div>
    </div>
  );
}

export function UpdatesView({ games, onOpen, onUpdate, onLaunch, onOpenSteamDownloads, onSteamKeepUpdated }: Props) {
  const installed = games.filter((g) => g.installed);
  const pending = installed.filter(hasPendingUpdate);
  const unknown = installed.filter((g) => !g.update || g.update.status === 'unknown');
  const upToDate = installed.filter((g) => g.update?.status === 'upToDate');
  const byTitle = (a: Game, b: Game) => a.title.localeCompare(b.title, locale());
  const row = (g: Game) => <UpdateRow key={g.id} g={g} onOpen={onOpen} onUpdate={onUpdate} onLaunch={onLaunch} />;
  const totalBytes = pending.reduce((n, g) => n + (g.update?.remainingBytes ?? 0), 0);

  return (
    <div className="library">
      <div className="library-head">
        <h1>{t('Atualizações')}</h1>
        <span className="muted">
          {pending.length
            ? t('{n} por atualizar', { n: pending.length }) + (totalBytes ? ` · ${formatSize(totalBytes)}` : '')
            : t('Tudo atualizado')}
        </span>
        <div className="grow" />
        {pending.some((g) => g.platform === 'steam' && g.update?.updateOnLaunch) && (
          <button
            className="btn-update"
            title={t('Põe as atualizações pendentes da Steam em prioridade alta para começarem já. A Steam fecha e volta a abrir.')}
            onClick={onSteamKeepUpdated}
          >
            <UpdateIcon width={16} /> {t('Atualizar tudo agora')}
          </button>
        )}
        {pending.some((g) => g.platform === 'steam') && (
          <button className="btn-ghost" onClick={onOpenSteamDownloads}>
            <UpdateIcon width={16} /> {t('Abrir transferências da Steam')}
          </button>
        )}
      </div>

      {pending.length > 0 && (
        <section className="updates-section">
          <h2>{t('Com Atualização')}</h2>
          <div className="grid list">{pending.sort(byTitle).map(row)}</div>
        </section>
      )}
      {unknown.length > 0 && (
        <section className="updates-section">
          <h2>{t('Sem Informação')}</h2>
          <p className="muted small">{t('Estas plataformas não indicam se há atualizações. Abrir o jogo pelo launcher aplica as que houver.')}</p>
          <div className="grid list">{unknown.sort(byTitle).map(row)}</div>
        </section>
      )}
      {upToDate.length > 0 && (
        <section className="updates-section">
          <h2>{t('Atualizados')}</h2>
          <div className="grid list">{upToDate.sort(byTitle).map(row)}</div>
        </section>
      )}
      {installed.length === 0 && <div className="empty">{t('Não há jogos instalados.')}</div>}
    </div>
  );
}
