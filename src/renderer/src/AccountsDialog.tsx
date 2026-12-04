import { useEffect, useState } from 'react';
import { AccountsStatus, PlatformId, ScanResult, Settings } from '../../shared/types';

interface Props {
  settings: Settings;
  /** Last scan, to show which platforms were found on this PC */
  results: ScanResult[];
  onClose(): void;
  /** Called after any change that should trigger a new scan. */
  onChanged(next?: Settings): void;
}

type Busy = null | 'epic' | 'gog' | 'steam';

const LOCAL_ONLY: { id: PlatformId; name: string }[] = [
  { id: 'xbox', name: 'Xbox / Microsoft Store' },
  { id: 'ea', name: 'EA app' },
  { id: 'ubisoft', name: 'Ubisoft Connect' },
  { id: 'battlenet', name: 'Battle.net' },
  { id: 'other', name: 'Outros launchers (ex.: Hytale)' }
];

/** Text for a platform without online login, from the last scan. */
export function localStatus(r: ScanResult | undefined): { found: boolean; text: string } {
  if (!r) return { found: false, text: 'Ainda não procurei. Carrega em Atualizar.' };
  if (!r.ok) return { found: false, text: `Erro ao procurar: ${r.error ?? 'desconhecido'}` };
  if (r.notFound) return { found: false, text: 'Não encontrada neste PC.' };
  const n = r.games.filter((g) => g.installed).length;
  return { found: true, text: `Ligada neste PC · ${n} ${n === 1 ? 'jogo instalado' : 'jogos instalados'}` };
}

export function AccountsDialog({ settings, results, onClose, onChanged }: Props) {
  const [status, setStatus] = useState<AccountsStatus>({});
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  // Never holds the saved key: only what the user types now
  const [apiKey, setApiKey] = useState('');
  const [removeKey, setRemoveKey] = useState(false);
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
    if (!window.confirm('Desligar esta conta? A sessão é apagada deste PC e terminada na plataforma. Para voltar a ligar, tens de fazer login outra vez.')) return;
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
    const keyChange = apiKey.trim() ? apiKey.trim() : removeKey ? '' : undefined;
    if (removeKey) setChanged(true);
    const steamChanged = keyChange !== undefined || steamId !== (settings.steamId ?? '');
    if (steamChanged) onChanged({ ...settings, steamApiKey: keyChange, steamId: steamId.trim() });
    else if (changed) onChanged();
    onClose();
  };

  // Browser login: open the page, then the user pastes the code shown at the end
  const [pasting, setPasting] = useState<null | 'epic' | 'gog'>(null);
  const [code, setCode] = useState('');
  const openBrowser = async (id: 'epic' | 'gog') => {
    setError(null);
    setCode('');
    const r = await window.gameCenter.openBrowserLogin(id);
    if (!r.ok) return setError(r.error ?? 'Não consegui abrir o navegador');
    setPasting(id);
  };
  const submitCode = async (id: 'epic' | 'gog') => {
    setBusy(id);
    setError(null);
    const r = await window.gameCenter.submitLoginCode(id, code);
    setBusy(null);
    setCode(''); // the code is single-use and secret: don't keep it around
    if (!r.ok) return setError(r.error ?? 'Erro desconhecido');
    setPasting(null);
    await refresh();
    setChanged(true);
  };

  const HELP = {
    epic: 'Depois de entrares, a página mostra um texto com "authorizationCode". Copia esse texto todo (ou só o código) e cola aqui.',
    gog: 'Depois de entrares, a página fica em branco. Copia o endereço completo da barra do navegador e cola aqui.'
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
          {!acc && pasting === id && (
            <div className="paste-code">
              <div className="muted small">{HELP[id]}</div>
              <div className="row">
                <input
                  className="grow"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Cola aqui"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && code.trim() && submitCode(id)}
                  autoFocus
                />
                <button className="primary" disabled={!code.trim() || busy !== null} onClick={() => submitCode(id)}>
                  {busy === id ? 'A ligar…' : 'Concluir'}
                </button>
              </div>
              <button className="link small" onClick={() => openBrowser(id)}>Abrir outra vez no navegador</button>
              {' · '}
              <button className="link small" onClick={() => { setPasting(null); connect(id); }}>Entrar numa janela da app</button>
            </div>
          )}
        </div>
        {acc ? (
          <button className="ghost" onClick={() => disconnect(id)}>Desligar</button>
        ) : (
          pasting !== id && (
            <button className="primary" onClick={() => openBrowser(id)} disabled={busy !== null}>
              {busy === id ? 'A aguardar login…' : 'Entrar no navegador'}
            </button>
          )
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
              {settings.hasSteamApiKey && !removeKey && (steamId || settings.steamId || status.steamDetectedId)
                ? 'Ligado: mostro a biblioteca completa'
                : 'Precisa de uma Web API key para mostrar os jogos por instalar'}
            </div>
            {settings.hasSteamApiKey && !removeKey && (
              <button
                className="ghost steam-logout"
                onClick={() => {
                  setRemoveKey(true);
                  setApiKey('');
                  setSteamId('');
                }}
              >
                Desligar Steam
              </button>
            )}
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
                <div className="row">
                  <input
                    className="grow"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={apiKey}
                    placeholder={settings.hasSteamApiKey && !removeKey ? 'Guardada e encriptada neste PC' : 'Cola aqui a tua key'}
                    onChange={(e) => setApiKey(e.target.value)}
                  />
                  {settings.hasSteamApiKey && !removeKey && (
                    <button className="ghost" onClick={() => setRemoveKey(true)}>
                      Apagar key
                    </button>
                  )}
                </div>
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

        <h3>Ligadas pelo PC (só jogos instalados)</h3>
        <p className="muted small">
          Estas plataformas não deixam outras apps ler a biblioteca da conta. Ficam ligadas sozinhas quando o launcher está
          instalado neste PC, e mostro os jogos que tens instalados.
        </p>
        {LOCAL_ONLY.map((p) => {
          const st = localStatus(results.find((r) => r.platform === p.id));
          return (
            <div key={p.id} className={`account ${st.found ? '' : 'disabled'}`}>
              <span className={`dot ${p.id}`} />
              <div className="grow">
                <div className="account-name">{p.name}</div>
                <div className="muted small">{st.text}</div>
              </div>
              {st.found && <span className="status on">Ligada</span>}
            </div>
          );
        })}

        <div className="dialog-actions">
          <button className="primary" onClick={close}>Concluído</button>
        </div>
      </div>
    </div>
  );
}
