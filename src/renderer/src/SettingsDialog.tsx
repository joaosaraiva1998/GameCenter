import { Fragment, useEffect, useState } from 'react';
import { ManualGame, PLATFORM_LABELS, PlatformId, ScanResult, Settings } from '../../shared/types';
import { t, tn } from '../../shared/i18n';
import { ALL_HOME_ROWS, homeRowTitle } from './homeRows';

interface Props {
  settings: Settings;
  results: ScanResult[];
  onClose(): void;
  onSave(s: Settings): void;
}

const ALL: PlatformId[] = ['steam', 'epic', 'gog', 'xbox', 'ea', 'ubisoft', 'battlenet', 'other', 'manual'];

export function SettingsDialog({ settings, results, onClose, onSave }: Props) {
  const [s, setS] = useState<Settings>(settings);
  const [title, setTitle] = useState('');
  const [exe, setExe] = useState('');
  const [cover, setCover] = useState('');
  const [logPath, setLogPath] = useState('');
  useEffect(() => {
    void window.gameCenter.logPath().then(setLogPath);
  }, []);

  const status = (p: PlatformId) => {
    if (s.disabledPlatforms.includes(p)) return t('Desligado');
    const r = results.find((x) => x.platform === p);
    if (!r) return '—';
    if (!r.ok) return t('Erro: {error}', { error: t(r.error ?? '') });
    if (p === 'manual') return r.games.length ? tn(r.games.length, '1 jogo', '{n} jogos') : t('Nenhum jogo adicionado');
    if (r.notFound) return t('Não encontrada neste PC');
    return tn(r.games.length, '1 jogo', '{n} jogos');
  };

  const homeHidden = s.homeHidden ?? [];
  const toggleHomeRow = (id: string) =>
    setS({ ...s, homeHidden: homeHidden.includes(id) ? homeHidden.filter((x) => x !== id) : [...homeHidden, id] });

  const togglePlatform = (p: PlatformId) =>
    setS({
      ...s,
      disabledPlatforms: s.disabledPlatforms.includes(p)
        ? s.disabledPlatforms.filter((x) => x !== p)
        : [...s.disabledPlatforms, p]
    });

  const pick = async () => {
    const p = await window.gameCenter.pickExe();
    if (p) {
      setExe(p);
      if (!title) setTitle(p.split(/[\\/]/).pop()!.replace(/\.[^.]+$/, ''));
    }
  };

  const addManual = () => {
    if (!title.trim() || !exe.trim()) return;
    const g: ManualGame = { id: crypto.randomUUID(), title: title.trim(), exePath: exe.trim(), coverUrl: cover.trim() || undefined };
    setS({ ...s, manualGames: [...s.manualGames, g] });
    setTitle('');
    setExe('');
    setCover('');
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog">
        <h2>{t('Definições')}</h2>

        <h3>Idioma / Language</h3>
        <div className="segmented lang-pick">
          {(
            [
              ['pt', 'Português'],
              ['en', 'English']
            ] as const
          ).map(([k, label]) => (
            <button key={k} className={(s.language ?? 'pt') === k ? 'on' : ''} onClick={() => setS({ ...s, language: k })}>
              {label}
            </button>
          ))}
        </div>

        <h3>{t('Janela')}</h3>
        <label className="row">
          <input type="checkbox" checked={s.minimizeToTray !== false} onChange={(e) => setS({ ...s, minimizeToTray: e.target.checked })} />
          <span className="grow">{t('Ao fechar a janela, continuar a correr na área de notificação (junto ao relógio)')}</span>
        </label>
        <p className="muted small">{t('Para sair de vez, usa "Sair" no ícone do Game Hub junto ao relógio.')}</p>

        <h3>{t('Início')}</h3>
        <p className="muted small">{t('Escolhe as linhas que aparecem no Início. As linhas sem jogos ficam escondidas.')}</p>
        <div className="home-rows">
          {ALL_HOME_ROWS.filter((r) => !r.platform).map((r) => (
            <label key={r.id} className="row">
              <input type="checkbox" checked={!homeHidden.includes(r.id)} onChange={() => toggleHomeRow(r.id)} />
              <span className="grow">{homeRowTitle(r)}</span>
            </label>
          ))}
          <div className="home-rows-grid">
            <span />
            <span className="muted small">{t('Instalados')}</span>
            <span className="muted small">{t('Por Instalar')}</span>
            {ALL.map((p) => (
              <Fragment key={p}>
                <span className="row">
                  <span className={`dot ${p}`} /> {t(PLATFORM_LABELS[p])}
                </span>
                {(['installed', 'notInstalled'] as const).map((k) => (
                  <input
                    key={k}
                    type="checkbox"
                    aria-label={homeRowTitle({ id: `${p}:${k}`, kind: k, platform: p })}
                    checked={!homeHidden.includes(`${p}:${k}`)}
                    onChange={() => toggleHomeRow(`${p}:${k}`)}
                  />
                ))}
              </Fragment>
            ))}
          </div>
        </div>

        <h3>{t('Plataformas')}</h3>
        <div className="platform-list">
          {ALL.map((p) => (
            <label key={p} className="row">
              <input type="checkbox" checked={!s.disabledPlatforms.includes(p)} onChange={() => togglePlatform(p)} />
              <span className={`dot ${p}`} />
              <span className="grow">{t(PLATFORM_LABELS[p])}</span>
              <span className="muted small">{status(p)}</span>
            </label>
          ))}
        </div>

        <h3>{t('Adicionar jogo à mão')}</h3>
        <div className="manual-form">
          <input placeholder={t('Nome')} value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="row">
            {/* Chosen in the file dialog only: the app runs just the programs you pick there */}
            <input className="grow" placeholder={t('Escolhe o .exe do jogo')} value={exe} readOnly onClick={pick} />
            <button className="secondary" onClick={pick}>{t('Escolher…')}</button>
          </div>
          <div className="row">
            <input
              className="grow"
              placeholder={t('Capa (opcional): endereço ou foto')}
              value={cover.startsWith('ghimg://') ? t('Foto escolhida do PC') : cover}
              readOnly={cover.startsWith('ghimg://')}
              onChange={(e) => setCover(e.target.value)}
            />
            {cover.startsWith('ghimg://') ? (
              <button className="secondary" onClick={() => setCover('')}>{t('Remover')}</button>
            ) : (
              <button className="secondary" onClick={async () => setCover((await window.gameCenter.pickImage()) ?? cover)}>{t('Escolher foto…')}</button>
            )}
          </div>
          {cover && <img className="cover-preview" src={cover} alt="" />}
          <button className="secondary" onClick={addManual} disabled={!title.trim() || !exe.trim()}>{t('Adicionar')}</button>
        </div>
        {s.manualGames.length > 0 && (
          <ul className="manual-list">
            {s.manualGames.map((g) => (
              <li key={g.id} className="row">
                <span className="grow">{g.title}<br /><span className="muted small">{g.exePath}</span></span>
                <button className="ghost" onClick={() => setS({ ...s, manualGames: s.manualGames.filter((x) => x.id !== g.id) })}>{t('Remover')}</button>
              </li>
            ))}
          </ul>
        )}

        <h3>{t('Registos de Erros')}</h3>
        <p className="muted small">
          {t('A app guarda os erros num ficheiro neste PC, para ajudar a perceber problemas. Não leva palavras-passe, códigos nem chaves, e não é enviado para lado nenhum.')}
        </p>
        <div className="row">
          <code className="grow log-path" title={logPath}>{logPath}</code>
          <button className="secondary" onClick={() => window.gameCenter.openLogs()}>{t('Abrir pasta')}</button>
        </div>

        <div className="dialog-actions">
          <span className="app-version muted small">Game Hub v{window.gameCenter.version}</span>
          <button className="ghost" onClick={onClose}>{t('Cancelar')}</button>
          <button className="primary" onClick={() => onSave(s)}>{t('Guardar e atualizar')}</button>
        </div>
      </div>
    </div>
  );
}
