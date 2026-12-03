import { useState } from 'react';
import { ManualGame, PLATFORM_LABELS, PlatformId, ScanResult, Settings } from '../../shared/types';

interface Props {
  settings: Settings;
  results: ScanResult[];
  onClose(): void;
  onSave(s: Settings): void;
}

const ALL: PlatformId[] = ['steam', 'epic', 'gog', 'xbox', 'ea', 'ubisoft', 'battlenet', 'manual'];

export function SettingsDialog({ settings, results, onClose, onSave }: Props) {
  const [s, setS] = useState<Settings>(settings);
  const [title, setTitle] = useState('');
  const [exe, setExe] = useState('');
  const [cover, setCover] = useState('');

  const status = (p: PlatformId) => {
    if (s.disabledPlatforms.includes(p)) return 'Desligado';
    const r = results.find((x) => x.platform === p);
    if (!r) return '—';
    if (!r.ok) return `Erro: ${r.error}`;
    if (r.notFound) return 'Não encontrado neste PC';
    return `${r.games.length} jogos`;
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

        <h3>Steam: biblioteca completa</h3>
        <p className="muted small">
          Para ver os jogos que tens mas não instalaste, cria uma chave grátis em{' '}
          <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noreferrer">steamcommunity.com/dev/apikey</a>{' '}
          e garante que os “detalhes do jogo” do teu perfil são públicos. O SteamID é detetado automaticamente.
        </p>
        <label className="field">
          Steam Web API key
          <input type="password" value={s.steamApiKey ?? ''} onChange={(e) => setS({ ...s, steamApiKey: e.target.value })} />
        </label>
        <label className="field">
          SteamID64 (opcional)
          <input value={s.steamId ?? ''} placeholder="Automático" onChange={(e) => setS({ ...s, steamId: e.target.value })} />
        </label>

        <h3>Adicionar jogo à mão</h3>
        <div className="manual-form">
          <input placeholder="Nome" value={title} onChange={(e) => setTitle(e.target.value)} />
          <div className="row">
            <input className="grow" placeholder="Caminho do .exe" value={exe} onChange={(e) => setExe(e.target.value)} />
            <button className="secondary" onClick={pick}>Escolher…</button>
          </div>
          <input placeholder="URL da capa (opcional)" value={cover} onChange={(e) => setCover(e.target.value)} />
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

        <div className="dialog-actions">
          <button className="ghost" onClick={onClose}>Cancelar</button>
          <button className="primary" onClick={() => onSave(s)}>Guardar e atualizar</button>
        </div>
      </div>
    </div>
  );
}
