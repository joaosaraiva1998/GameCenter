import { useEffect, useRef, useState } from 'react';
import { AccountsStatus, LauncherAccount, OnlineAccountId, PlatformId, ScanResult, Settings } from '../../shared/types';
import { t, tn } from '../../shared/i18n';

interface Props {
  settings: Settings;
  /** Last scan, to show which platforms were found on this PC */
  results: ScanResult[];
  onClose(): void;
  /** Called after any change that should trigger a new scan. */
  onChanged(next?: Settings): void;
}

type Busy = null | OnlineAccountId | 'steam';

/**
 * GOG and Microsoft end the login on a blank page with the code only in the address, and
 * Microsoft erases it after 3 s, so the browser can't hand it over: they open the official
 * page in a window of the app instead (in-memory, nothing kept), which catches the code itself.
 */
// GOG logs in in the real browser: its human check (reCAPTCHA) fails inside app windows
const WINDOW_LOGIN: OnlineAccountId[] = ['xbox', 'ea', 'ubisoft', 'battlenet'];

const LOCAL_ONLY: { id: PlatformId; name: string }[] = [
  { id: 'epic', name: 'Epic Games Launcher' },
  { id: 'gog', name: 'GOG Galaxy' },
  { id: 'ea', name: 'EA app' },
  { id: 'ubisoft', name: 'Ubisoft Connect' },
  { id: 'battlenet', name: 'Battle.net' },
  { id: 'other', name: 'Outros Launchers' }
];

/** A launcher account's name as the app shows it, in the chosen language */
export function accountLabel(name: string): string {
  const m = /^conta (\S+)(?: n\.º …(\w+))?$/.exec(name);
  if (!m) return t(name);
  return m[2] ? t('conta {platform} n.º …{id}', { platform: m[1], id: m[2] }) : t('conta {platform}', { platform: m[1] });
}

/** Text for a platform without online login, from the last scan. */
export function localStatus(r: ScanResult | undefined, linked: boolean, account?: string): { found: boolean; text: string } {
  if (!r) return { found: false, text: t('Ainda não procurei. Carrega em Atualizar.') };
  if (!r.ok) return { found: false, text: t('Erro ao procurar: {error}', { error: t(r.error ?? 'desconhecido') }) };
  if (r.notFound) return { found: false, text: t(linked ? 'Ligada, mas o launcher já não está instalado neste PC.' : 'Não encontrada neste PC.') };
  const n = r.unlinked ? r.unlinked.installedCount : r.games.filter((g) => g.installed).length;
  const jogos = tn(n, '1 jogo instalado', '{n} jogos instalados');
  return {
    found: true,
    text: linked
      ? `${account ? t('Ligado como {name}', { name: accountLabel(account) }) : t('Ligado')} · ${jogos}`
      : t('Não ligado · encontrei o launcher e {games}', { games: jogos })
  };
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

  const connect = async (id: OnlineAccountId) => {
    setBusy(id);
    setError(null);
    const r = await window.gameCenter.connectAccount(id);
    setBusy(null);
    if (!r.ok) {
      // Google sign-in is blocked in app windows: continue in the browser
      if (id === 'gog' && /Google/.test(r.error ?? '')) {
        await openBrowser(id);
        setError(r.error ? t(r.error) : null);
        return;
      }
      if (r.error !== 'Login cancelado') setError(t(r.error ?? 'Erro desconhecido'));
      return;
    }
    await refresh();
    setChanged(true);
  };

  const disconnect = async (id: OnlineAccountId) => {
    if (!window.confirm(t('Desligar esta conta? A sessão e todos os dados desta plataforma (jogos guardados, capas, favoritos) são apagados deste PC. Para voltar a ligar, tens de fazer login outra vez.'))) return;
    await window.gameCenter.disconnectAccount(id);
    await refresh();
    onChanged(await window.gameCenter.forgetPlatform(id));
  };

  // Latest choice, so quick clicks on several rows don't undo each other before the settings come back
  const linkedRef = useRef(new Set(settings.linkedPlatforms ?? []));
  useEffect(() => {
    linkedRef.current = new Set(settings.linkedPlatforms ?? []);
  }, [settings.linkedPlatforms]);
  // Accounts signed into the launchers on this PC (names only)
  const [launchers, setLaunchers] = useState<Partial<Record<PlatformId, LauncherAccount>>>({});
  const [linking, setLinking] = useState<PlatformId | null>(null);
  const checkLauncher = async (id: PlatformId) => {
    const acc = await window.gameCenter.launcherAccount(id);
    setLaunchers((cur) => ({ ...cur, [id]: acc }));
    return acc;
  };
  useEffect(() => {
    LOCAL_ONLY.forEach((p) => void checkLauncher(p.id));
  }, []);
  const startLink = async (id: PlatformId) => {
    setError(null);
    await checkLauncher(id);
    setLinking(id);
  };

  const toggleLocal = async (id: PlatformId, name: string, on: boolean) => {
    if (!on) {
      if (!window.confirm(t('Desligar {name}? Todos os dados dela no Game Hub (jogos, capas, favoritos) são apagados. Não é apagado nada no launcher.', { name: t(name) }))) return;
      linkedRef.current.delete(id);
      return onChanged(await window.gameCenter.forgetPlatform(id));
    }
    const cur = new Set(linkedRef.current);
    if (on) cur.add(id);
    else cur.delete(id);
    linkedRef.current = cur;
    onChanged({ ...settings, linkedPlatforms: [...cur] });
  };

  const steamLinked = !!settings.hasSteamApiKey && !removeKey && !!(settings.steamId || status.steamDetectedId);
  const [steamStep, setSteamStep] = useState(false);
  const steamSignIn = async (): Promise<boolean> => {
    setBusy('steam');
    setError(null);
    const r = await window.gameCenter.steamSignIn();
    setBusy(null);
    if (r.ok && r.steamId) {
      setSteamId(r.steamId);
      return true;
    }
    if (r.error !== 'Login cancelado') setError(t(r.error ?? 'Erro desconhecido'));
    return false;
  };
  // Preferred: paste the Web API key; the SteamID comes from the Steam on this PC. Signing in
  // in the browser is only needed when this PC has no Steam account to read it from.
  const startSteam = () => {
    setApiKey('');
    setSteamStep(true);
  };
  const finishSteam = () => {
    const key = apiKey.trim();
    const id = steamId || status.steamDetectedId || '';
    if (!key || !id) return;
    setApiKey(''); // not kept in the window
    setRemoveKey(false);
    setSteamStep(false);
    onChanged({ ...settings, steamApiKey: key, steamId: id });
  };
  const disconnectSteam = () => {
    if (!window.confirm(t('Desligar a Steam? A Web API key, o SteamID e os dados guardados da Steam (capas, favoritos) são apagados deste PC. Os jogos instalados continuam a aparecer.'))) return;
    setRemoveKey(true);
    setApiKey('');
    setSteamId('');
    void window.gameCenter.forgetPlatform('steam').then((s) => onChanged(s));
  };

  const close = () => {
    if (changed) onChanged();
    onClose();
  };

  // Browser login: open the page, then the user pastes the code shown at the end
  const [pasting, setPasting] = useState<null | OnlineAccountId>(null);
  const [loginUrl, setLoginUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copyLink = async () => {
    if (!loginUrl) return;
    await navigator.clipboard.writeText(loginUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const [code, setCode] = useState('');
  const openBrowser = async (id: OnlineAccountId) => {
    setError(null);
    setCode('');
    const r = await window.gameCenter.openBrowserLogin(id);
    setLoginUrl(r.url ?? null);
    if (!r.ok) setError(t('Não consegui abrir o navegador. Usa "Copiar link" e abre-o tu.'));
    setPasting(id);
  };
  const submitCode = (id: OnlineAccountId) => submitWith(id, code);
  const submitWith = async (id: OnlineAccountId, text: string) => {
    setBusy(id);
    setError(null);
    const r = await window.gameCenter.submitLoginCode(id, text);
    setBusy(null);
    setCode(''); // the code is single-use and secret: don't keep it around
    if (!r.ok) return setError(t(r.error ?? 'Erro desconhecido'));
    setPasting(null);
    await refresh();
    setChanged(true);
  };

  // GOG in the browser: as soon as the final address is copied, finish by itself
  useEffect(() => {
    if (pasting !== 'gog') return;
    let stop = false;
    const timer = setInterval(async () => {
      if (stop || busy) return;
      const url = await window.gameCenter.clipboardLogin('gog');
      if (url && !stop) {
        stop = true;
        setCode(url);
        void submitWith('gog', url);
      }
    }, 1000);
    return () => {
      stop = true;
      clearInterval(timer);
    };
  }, [pasting]);

  const HELP: Partial<Record<OnlineAccountId, string>> = {
    epic: 'Abri o login da Epic no teu navegador (se não o vês, está na barra de tarefas). Depois de entrares, a página mostra um texto com "authorizationCode": copia esse texto todo (ou só o código) e cola aqui.',
    xbox: 'Abri o login da Microsoft no teu navegador (se não o vês, está na barra de tarefas). Entra com a conta da Xbox. No fim a página fica em branco e parece que não deu: é normal, o código está no endereço. Nessa página carrega Ctrl+L e depois Ctrl+C para copiar o endereço todo (começa por login.live.com/oauth20_desktop.srf) e cola aqui. Nota: a Xbox só mostra os jogos que já jogaste pelo menos uma vez.',
    gog: 'Abri o login do GOG no teu navegador (se não o vês, está na barra de tarefas). Depois de entrares, a página fica em branco e parece que não deu: é normal, o código está no endereço. Nessa página carrega Ctrl+L e depois Ctrl+C para copiar o endereço: a app apanha-o sozinha (ou cola-o aqui).'
  };

  // Plain function (not a component) so the rows are not remounted on every render
  /** What linking a launcher shows, for the platforms where it isn't the whole library */
  const launcherNote = (id: PlatformId): string | null => {
    if (id === 'epic')
      return status.epic
        ? null
        : t('Pelo launcher só vejo os jogos instalados. Para veres também os que tens por instalar, usa “{button}” na linha {name} acima.', {
            button: t('Entrar no navegador'),
            name: 'Epic Games'
          });
    if (id === 'gog')
      return status.gog
        ? null
        : t('Pelo GOG Galaxy só vejo os jogos que ele já sincronizou neste PC. Para veres a biblioteca toda, usa “{button}” na linha {name} acima.', {
            button: t('Entrar no navegador'),
            name: 'GOG'
          });
    const web: Partial<Record<PlatformId, string>> = { ea: 'EA app', ubisoft: 'Ubisoft Connect', battlenet: 'Battle.net' };
    if (web[id])
      return status[id as OnlineAccountId]
        ? null
        : t('Pelo launcher só vejo os jogos instalados. Para veres também os que tens por instalar, usa “{button}” na linha {name} acima.', {
            button: t('Entrar'),
            name: web[id]!
          });
    return t('Desta plataforma só consigo mostrar os jogos instalados: não tem login para outras apps, por isso os que tens por instalar não aparecem.');
  };

  const accountRow = (id: OnlineAccountId, name: string) => {
    const acc = status[id];
    return (
      <div className="account">
        <span className={`dot ${id}`} />
        <div className="grow">
          <div className="account-name">{name}</div>
          <div className="muted small">
            {acc
              ? t('Ligado como {name}', { name: acc.displayName })
              : t(
                  WINDOW_LOGIN.includes(id)
                    ? 'Não ligado. O login abre a página oficial numa janela; escreves tu os teus dados.'
                    : 'Não ligado: só mostro os jogos instalados'
                )}
          </div>
          {id === 'xbox' && (
            <div className="muted small launcher-hint">
              {t('Mesmo com login, a Microsoft só indica os jogos que já jogaste pelo menos uma vez, não todos os que compraste.')}
            </div>
          )}
          {acc && id === 'xbox' && (
            <label className="row small muted xbox-played">
              <input
                type="checkbox"
                checked={!!settings.showXboxPlayed}
                onChange={(e) => onChanged({ ...settings, showXboxPlayed: e.target.checked })}
              />
              {t('Mostrar também os jogos que só jogaste (Game Pass, gratuitos, demos). A Xbox não diz quais são teus.')}
            </label>
          )}
          {!acc && pasting === id && (
            <div className="paste-code">
              <div className="muted small">{t(HELP[id] ?? '')}</div>
              <div className="row">
                <input
                  className="grow"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t('Cola aqui')}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && code.trim() && submitCode(id)}
                  autoFocus
                />
                <button className="primary" disabled={!code.trim() || busy !== null} onClick={() => submitCode(id)}>
                  {t(busy === id ? 'A ligar…' : 'Concluir')}
                </button>
              </div>
              <div className="links">
                <button className="link small" onClick={() => openBrowser(id)}>{t('Abrir outra vez no navegador')}</button>
                {loginUrl && (
                  <button className="link small" onClick={copyLink}>{t(copied ? 'Link copiado' : 'Não abriu? Copiar link')}</button>
                )}
                <button className="link small" onClick={() => { setPasting(null); connect(id); }}>{t('Entrar numa janela da app')}</button>
              </div>
            </div>
          )}
        </div>
        {acc ? (
          <button className="ghost" onClick={() => disconnect(id)}>{t('Desligar')}</button>
        ) : (
          pasting !== id &&
          (WINDOW_LOGIN.includes(id) ? (
            <div className="account-actions">
              <button className="primary" onClick={() => connect(id)} disabled={busy !== null}>
                {t(busy === id ? 'Continua na janela de login…' : 'Entrar')}
              </button>
              {id === 'xbox' && (
                <button className="link small" onClick={() => openBrowser(id)} disabled={busy !== null}>
                  {t('ou no navegador')}
                </button>
              )}
            </div>
          ) : (
            <button className="primary" onClick={() => openBrowser(id)} disabled={busy !== null}>
              {t(busy === id ? 'A aguardar login…' : 'Entrar no navegador')}
            </button>
          ))
        )}
      </div>
    );
  };

  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="dialog">
        <h2>{t('Contas')}</h2>
        <p className="muted small">
          {t('Liga as tuas contas para veres também os jogos que tens mas não instalaste. O login é feito na página oficial de cada plataforma; a app só guarda o acesso, encriptado neste PC.')}
        </p>
        {error && <div className="error">{error}</div>}

        <h3>{t('Biblioteca Completa (recomendado)')}</h3>
        <p className="muted small">
          {t('Entra com a conta de cada plataforma para veres a biblioteca toda: os jogos instalados, os que tens por instalar e o tempo de jogo.')}
        </p>
        <div className="account steam-account">
          <span className="dot steam" />
          <div className="grow">
            <div className="account-name">Steam</div>
            <div className="muted small">
              {steamLinked
                ? t('Ligado como {name}', { name: settings.steamId || status.steamDetectedId || t('conta Steam') })
                : t('Não ligado: só mostro os jogos instalados. Para veres também os que tens por instalar, usa “{button}”.', { button: t('Ligar com Web API key') })}
            </div>
            {!steamLinked && steamStep && (
              <div className="paste-code">
                <div className="muted small">
                  {steamId || status.steamDetectedId ? t('Conta Steam: {id}. ', { id: steamId || status.steamDetectedId }) : ''}
                  {t('Cola a tua Web API key (é grátis):')}{' '}
                  <a href="https://steamcommunity.com/dev/apikey" target="_blank" rel="noreferrer">
                    {t('criar chave')}
                  </a>
                  {t('. Em “Domínio” podes pôr')} <code>localhost</code>. {t('Os detalhes de jogo do teu perfil têm de estar públicos.')}
                </div>
                <div className="row">
                  <input
                    className="grow"
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder={t('Cola aqui a tua Web API key')}
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && apiKey.trim() && finishSteam()}
                    autoFocus
                  />
                  <button className="primary" disabled={!apiKey.trim() || !(steamId || status.steamDetectedId)} onClick={finishSteam}>
                    {t('Concluir')}
                  </button>
                </div>
                {!(steamId || status.steamDetectedId) && (
                  <div className="muted small">{t('Não encontrei a conta Steam deste PC. Entra no navegador só para eu saber o teu SteamID:')}</div>
                )}
                <button className="link small" onClick={steamSignIn} disabled={busy !== null}>
                  {t(busy === 'steam' ? 'Continua no navegador…' : steamId || status.steamDetectedId ? 'Usar outra conta (entrar no navegador)' : 'Entrar no navegador')}
                </button>
              </div>
            )}
          </div>
          {steamLinked ? (
            <button className="ghost" onClick={disconnectSteam}>
              {t('Desligar')}
            </button>
          ) : (
            !steamStep && (
              <button className="primary" onClick={startSteam} disabled={busy !== null}>
                {t('Ligar com Web API key')}
              </button>
            )
          )}
        </div>

        {accountRow('epic', 'Epic Games')}
        {accountRow('gog', 'GOG')}
        {accountRow('xbox', 'Xbox / Microsoft Store')}
        {accountRow('ea', 'EA app')}
        {accountRow('ubisoft', 'Ubisoft Connect')}
        {accountRow('battlenet', 'Battle.net')}
        <p className="muted small">
          {t('A EA, a Ubisoft e a Battle.net não têm uma forma oficial de outras apps lerem a biblioteca. Uso a mesma ligação que apps como o Playnite: funciona, mas pode deixar de funcionar se elas a mudarem.')}
        </p>

        <h3>{t('Ligadas pelo PC (alternativa)')}</h3>
        <p className="muted small">
          {t('Forma secundária, para quando não entras com a conta acima. Pelo launcher falta informação: em geral só vejo os jogos instalados, sem os que tens por instalar nem o tempo de jogo. Confirmas tu antes de ligar; não leio palavras-passe nem tokens, e nada sai do teu PC.')}
        </p>
        {LOCAL_ONLY.map((p) => {
          const linked = (settings.linkedPlatforms ?? []).includes(p.id);
          const acc = launchers[p.id];
          const st = localStatus(results.find((r) => r.platform === p.id), linked, acc?.name);
          const note = launcherNote(p.id);
          return (
            <div key={p.id} className={`account launcher ${st.found ? '' : 'disabled'}`}>
              <span className={`dot ${p.id}`} />
              <div className="grow">
                <div className="account-name">{t(p.name)}</div>
                <div className="muted small">{st.text}</div>
                {note && linking !== p.id && <div className="muted small launcher-hint">{note}</div>}
                {!linked && linking === p.id && acc && (
                  <div className="paste-code">
                    {acc.signedIn ? (
                      <>
                        <div className="muted small">
                          {t('Encontrei a sessão de')} <b>{acc.name ? accountLabel(acc.name) : t('uma conta')}</b>{' '}
                          {t('no launcher {name} deste PC. Ligar esta conta ao Game Hub? Mostro os jogos que ela tem instalados aqui; não leio nem guardo palavras-passe.', { name: t(p.name) })}
                        </div>
                        {note && <div className="small launcher-warn">{t('Atenção:')} {note}</div>}
                        <div className="row">
                          <button className="primary" onClick={() => { setLinking(null); toggleLocal(p.id, p.name, true); }}>{t('Ligar esta conta')}</button>
                          <button className="ghost" onClick={() => setLinking(null)}>{t('Cancelar')}</button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="muted small">
                          {t('Não encontrei nenhuma sessão iniciada no launcher {name}. Abre o launcher, entra com a tua conta e depois carrega em “Verificar outra vez”.', { name: t(p.name) })}
                        </div>
                        <div className="row">
                          {acc.open && (
                            <button className="primary" onClick={() => window.gameCenter.run(acc.open!)}>{t('Abrir o launcher')}</button>
                          )}
                          <button className="ghost" onClick={() => checkLauncher(p.id)}>{t('Verificar outra vez')}</button>
                          <button className="ghost" onClick={() => setLinking(null)}>{t('Cancelar')}</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
              {linked ? (
                <button className="ghost" onClick={() => toggleLocal(p.id, p.name, false)}>
                  {t('Desligar')}
                </button>
              ) : (
                linking !== p.id && (
                  <button className="primary" disabled={!st.found} title={st.found ? undefined : t('Instala o launcher desta plataforma primeiro')} onClick={() => startLink(p.id)}>
                    {t('Ligar')}
                  </button>
                )
              )}
            </div>
          );
        })}

        <div className="dialog-actions">
          <button className="primary" onClick={close}>{t('Concluído')}</button>
        </div>
      </div>
    </div>
  );
}
