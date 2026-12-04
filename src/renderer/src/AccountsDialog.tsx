import { useEffect, useState } from 'react';
import { AccountsStatus, Settings } from '../../shared/types';

interface Props {
  settings: Settings;
  onClose(): void;
  /** Called after any change that should trigger a new scan. */
  onChanged(next?: Settings): void;
}

type Busy = null | 'epic' | 'gog' | 'steam';

const LOCAL_ONLY = [
  { id: 'xbox', name: 'Xbox / Microsoft Store' },
  { id: 'ea', name: 'EA app' },
  { id: 'ubisoft', name: 'Ubisoft Connect' },
  { id: 'battlenet', name: 'Battle.net' }
];

export function AccountsDialog({ settings, onClose, onChanged }: Props) {
  const [status, setStatus] = useState<AccountsStatus>({});
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [apiKey, setApiKey] = useState(settings.steamApiKey ?? '');
  const [steamId, setSteamId] = useState(settings.steamId ?? '');
  const [changed, setChanged] = useState(false);

  const refresh = async () => setStatus(await window.gameCenter.accounts());
  useEffect(() => {
    refresh();
  }, []);

  const connect = async (id: 'epic' | 'gog') => {
    setBusy(id);
    setError(null);
    const r = await window.gameCenter.connectAccount(id);
    setBusy(null);
    if (!r.ok) {
      if (r.error !== 'Login cancelado') setError(r.error ?? 'Erro desconhecido');
      return;
    }
    await refresh();
    setChanged(true);
  };

  const disconnect = async (id: 'epic' | 'gog') => {
    await window.gameCenter.disconnectAccount(id);
    await refresh();
    setChanged(true);
  };

  const steamSignIn = async () => {
    setBusy('steam');
    setError(null);
    const r = await window.gameCenter.steamSignIn();
    setBusy(null);
    if (r.ok && r.steamId) setSteamId(r.steamId);
    else if (r.error !== 'Login cancelado') setError(r.error ?? 'Erro desconhecido');
  };

  const close = () => {
    const steamChanged = apiKey !== (settings.steamApiKey ?? '') || steamId !== (settings.steamId ?? '');
    if (steamChanged) onChanged({ ...settings, steamApiKey: apiKey.trim(), steamId: steamId.trim() });
    else if (changed) onChanged();
    onClose();
  };

  // Plain function (not a component) so the rows are not remounted on every render
  const accountRow = (id: 'epic' | 'gog', name: string) => {
    const acc = status[id];
    return (
      <div className="account">
        <span className={`dot ${id}`} />
        <div className="grow">
          <div className="account-name">{name}</div>
          <div className="muted small">
            {acc ? `Ligado como ${acc.displayName}` : 'Não ligado: só mostro os jogos instalados'}
          </div>
        </div>
        {acc ? (
          <button className="ghost" onClick={() => disconnect(id)}>Desligar</button>
        ) : (
          <button className="primary" onClick={() => connect(id)} disabled={busy !== null}>
            {busy === id ? 'A aguardar login…' : 'Ligar conta'}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog">
        <h2>Contas</h2>
        <p className="muted small">
          Liga as tuas contas para veres também os jogos que tens mas não instalaste. O login é feito na página
          oficial de cada plataforma; a app só guarda o acesso, encriptado neste PC.
        </p>
        {error && <div className="error">{error}</div>}

        <div className="account steam-account">
          <span className="dot steam" />
          <div className="grow">
            <div className="account-name">Steam</div>
            <div className="muted small">
              {settings.steamApiKey && (steamId || settings.steamId || status.steamDetectedId)
                ? 'Ligado: mostro a biblioteca completa'
                : 'Precisa de uma Web API key para mostrar os jogos por instalar'}
            </div>
            <div className="steam-fields">
              <label className="field">
                SteamID
                <div className="row">
                  <input className="grow" value={steamId} placeholder={status.steamDetectedId ? `${status.steamDetectedId} (detetado no teu PC)` : 'Detetado automaticamente'} onChange={(e) => setSteamId(e.target.value)} />
                  <button className="secondary" onClick={steamSignIn} disabled={busy !== null}>
                    {busy === 'steam' ? 'Continua no navegador…' : 'Entrar com Steam'}
                  </button>
                </div>
              </label>
              <label className="field">
                Web API key ·{' '}
                <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noreferrer">
                  criar chave grátis
                </a>
                <input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
              </label>
              <div className="muted small">
                {status.steamDetectedId && 'O SteamID já foi detetado no teu PC, só precisas da API key. '}
                Em “Domínio” podes pôr <code>localhost</code>. Os detalhes de jogo do teu perfil Steam têm de estar públicos.
              </div>
            </div>
          </div>
        </div>

        {accountRow('epic', 'Epic Games')}
        {accountRow('gog', 'GOG')}

        <h3>Só jogos instalados</h3>
        {LOCAL_ONLY.map((p) => (
          <div key={p.id} className="account disabled">
            <span className={`dot ${p.id}`} />
            <div className="grow">
              <div className="account-name">{p.name}</div>
              <div className="muted small">Ainda não há forma de ler a biblioteca desta conta a partir de outra app.</div>
            </div>
          </div>
        ))}

        <div className="dialog-actions">
          <button className="primary" onClick={close}>Concluído</button>
        </div>
      </div>
    </div>
  );
}
