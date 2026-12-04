import { useEffect, useState } from 'react';
import { ManualGame, PLATFORM_LABELS, PlatformId, ScanResult, Settings } from '../../shared/types';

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
    if (s.disabledPlatforms.includes(p)) return 'Desligado';
    const r = results.find((x) => x.platform === p);
    if (!r) return '—';
    if (!r.ok) return `Erro: ${r.error}`;
    if (p === 'manual') return r.games.length ? `${r.games.length} ${r.games.length === 1 ? 'jogo' : 'jogos'}` : 'Nenhum jogo adicionado';
    if (r.notFound) return 'Não encontrada neste PC';
    return `${r.games.length} ${r.games.length === 1 ? 'jogo' : 'jogos'}`;
  };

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
        <h2>Definições</h2>

        <h3>Janela</h3>
        <label className="row">
          <input type="checkbox" checked={!!s.minimizeToTray} onChange={(e) => setS({ ...s, minimizeToTray: e.target.checked })} />
          <span className="grow">Ficar na área de notificação (junto ao relógio) ao minimizar ou fechar</span>
        </label>
        <p className="muted small">Para sair de vez, usa "Sair" no ícone do Game Hub junto ao relógio.</p>

        <h3>Plataformas</h3>
        <div className="platform-list">
          {ALL.map((p) => (
            <label key={p} className="row">
              <input type="checkbox" checked={!s.disabledPlatforms.includes(p)} onChange={() => togglePlatform(p)} />
              <span className={`dot ${p}`} />
              <span className="grow">{PLATFORM_LABELS[p]}</span>
              <span className="muted small">{status(p)}</span>
            </label>
          ))}
        </div>

        <h3>Adicionar jogo à mão</h3>
        <div className="manual-form">
          <input placeholder="Nome" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="row">
            {/* Chosen in the file dialog only: the app runs just the programs you pick there */}
            <input className="grow" placeholder="Escolhe o .exe do jogo" value={exe} readOnly onClick={pick} />
            <button className="secondary" onClick={pick}>Escolher…</button>
          </div>
          <div className="row">
            <input
              className="grow"
              placeholder="Capa (opcional): endereço ou foto"
              value={cover.startsWith('ghimg://') ? 'Foto escolhida do PC' : cover}
              readOnly={cover.startsWith('ghimg://')}
              onChange={(e) => setCover(e.target.value)}
            />
            {cover.startsWith('ghimg://') ? (
              <button className="secondary" onClick={() => setCover('')}>Remover</button>
            ) : (
              <button className="secondary" onClick={async () => setCover((await window.gameCenter.pickImage()) ?? cover)}>Escolher foto…</button>
            )}
          </div>
          {cover && <img className="cover-preview" src={cover} alt="" />}
          <button className="secondary" onClick={addManual} disabled={!title.trim() || !exe.trim()}>Adicionar</button>
        </div>
        {s.manualGames.length > 0 && (
          <ul className="manual-list">
            {s.manualGames.map((g) => (
              <li key={g.id} className="row">
                <span className="grow">{g.title}<br /><span className="muted small">{g.exePath}</span></span>
                <button className="ghost" onClick={() => setS({ ...s, manualGames: s.manualGames.filter((x) => x.id !== g.id) })}>Remover</button>
              </li>
            ))}
          </ul>
        )}

        <h3>Registos de erros</h3>
        <p className="muted small">
          A app guarda os erros num ficheiro neste PC, para ajudar a perceber problemas. Não leva palavras-passe, códigos
          nem chaves, e não é enviado para lado nenhum.
        </p>
        <div className="row">
          <code className="grow log-path" title={logPath}>{logPath}</code>
          <button className="secondary" onClick={() => window.gameCenter.openLogs()}>Abrir pasta</button>
        </div>

        <div className="dialog-actions">
          <span className="app-version muted small">Game Hub v{window.gameCenter.version}</span>
          <button className="ghost" onClick={onClose}>Cancelar</button>
          <button className="primary" onClick={() => onSave(s)}>Guardar e atualizar</button>
        </div>
      </div>
    </div>
  );
}
