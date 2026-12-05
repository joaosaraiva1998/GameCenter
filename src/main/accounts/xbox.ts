import { t as tr } from '../../shared/i18n';
import { normalizeGenres } from '../../shared/genres';
import { Game } from '../../shared/types';
import { openLoginWindow } from './loginWindow';
import { getToken, setToken, Token } from './store';

// Public client id of the Xbox app on Windows, the same one used by open-source
// tools such as xbox-webapi-python. The login is done on Microsoft's own page.
const CLIENT_ID = '000000004C12AE6F';
const REDIRECT_URI = 'https://login.live.com/oauth20_desktop.srf';
const SCOPE = 'service::user.auth.xboxlive.com::MBI_SSL';

export const XBOX_BROWSER_LOGIN =
  `https://login.live.com/oauth20_authorize.srf?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  `&response_type=code&scope=${encodeURIComponent(SCOPE)}&display=touch&locale=pt-PT`;

/** Accepts the address the browser ends on (…oauth20_desktop.srf?code=…) or just the code. */
export function parseXboxCode(text: string): string | undefined {
  const t = text.trim();
  try {
    const u = new URL(t);
    const code = u.searchParams.get('code');
    if (code) return code;
  } catch {
    /* not a URL */
  }
  return t.match(/[?&]code=([\w.!*-]+)/)?.[1] ?? t.match(/^M\.[\w.!*-]{10,}$/)?.[0];
}

interface MsTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user_id?: string;
  error_description?: string;
}

async function msToken(params: Record<string, string>, displayName?: string): Promise<Token> {
  const res = await fetch('https://login.live.com/oauth20_token.srf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: REDIRECT_URI, scope: SCOPE, ...params })
  });
  const j = (await res.json()) as MsTokenResponse;
  if (!res.ok || !j.access_token || !j.refresh_token)
    throw new Error(j.error_description ?? `A Microsoft respondeu ${res.status}`);
  const t: Token = {
    accessToken: j.access_token,
    refreshToken: j.refresh_token,
    expiresAt: Date.now() + (j.expires_in ?? 3600) * 1000,
    accountId: j.user_id ?? '',
    displayName: displayName ?? 'Xbox'
  };
  if (!displayName) {
    try {
      const x = await xsts(t);
      t.accountId = x.xuid;
      t.displayName = x.gamertag ?? 'Xbox';
    } catch (e) {
      // The Microsoft account works but has no Xbox profile yet
      throw new Error(tr('Esta conta Microsoft não tem perfil Xbox ativo ({error}).', { error: (e as Error).message }));
    }
  }
  return t;
}

interface XblResponse {
  Token: string;
  DisplayClaims: { xui: { uhs: string; xid?: string; gtg?: string }[] };
}

async function xblPost(url: string, body: unknown): Promise<XblResponse> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'x-xbl-contract-version': '1' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(tr('Xbox Live respondeu {status}', { status: res.status }));
  return (await res.json()) as XblResponse;
}

/** Exchanges the Microsoft token for an Xbox Live (XSTS) token. Never stored: made fresh when needed. */
async function xsts(t: Token): Promise<{ auth: string; xuid: string; gamertag?: string }> {
  let user: XblResponse | undefined;
  let lastErr: unknown;
  // Tokens from login.live.com go as they are; some accounts need the "d=" prefix
  for (const ticket of [t.accessToken, `d=${t.accessToken}`]) {
    try {
      user = await xblPost('https://user.auth.xboxlive.com/user/authenticate', {
        RelyingParty: 'http://auth.xboxlive.com',
        TokenType: 'JWT',
        Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: ticket }
      });
      break;
    } catch (e) {
      lastErr = e;
    }
  }
  if (!user) throw lastErr;
  const x = await xblPost('https://xsts.auth.xboxlive.com/xsts/authorize', {
    RelyingParty: 'http://xboxlive.com',
    TokenType: 'JWT',
    Properties: { SandboxId: 'RETAIL', UserTokens: [user.Token] }
  });
  const claim = x.DisplayClaims.xui[0];
  if (!claim?.xid) throw new Error('sem XUID');
  return { auth: `XBL3.0 x=${claim.uhs};${x.Token}`, xuid: claim.xid, gamertag: claim.gtg };
}

export async function loginXboxWithCode(text: string): Promise<Token> {
  const code = parseXboxCode(text);
  if (!code) throw new Error('Não encontrei o código. Copia o endereço completo da página da Microsoft depois do login.');
  const t = await msToken({ grant_type: 'authorization_code', code });
  await setToken('xbox', t);
  return t;
}

export async function loginXbox(): Promise<Token> {
  const code = await openLoginWindow({
    url: XBOX_BROWSER_LOGIN,
    partition: 'xbox-login',
    title: tr('Entrar na Microsoft / Xbox'),
    capture: (url) => (url.startsWith(REDIRECT_URI) ? (new URL(url).searchParams.get('code') ?? undefined) : undefined)
  });
  const t = await msToken({ grant_type: 'authorization_code', code });
  await setToken('xbox', t);
  return t;
}

async function validToken(): Promise<Token | undefined> {
  const t = await getToken('xbox');
  if (!t) return undefined;
  if (t.expiresAt - Date.now() > 60_000) return t;
  const fresh = await msToken({ grant_type: 'refresh_token', refresh_token: t.refreshToken }, t.displayName);
  fresh.accountId = t.accountId;
  await setToken('xbox', fresh);
  return fresh;
}

export interface TitleHubTitle {
  titleId?: string;
  pfn?: string | null;
  name?: string;
  type?: string;
  devices?: string[];
  displayImage?: string;
  productId?: string;
  images?: { url: string; type: string }[];
  detail?: { genres?: string[]; productId?: string };
  titleHistory?: { lastTimePlayed?: string };
}

/** PC games from the account's title history (only games played at least once show up there). */
export function xboxFromTitles(titles: TitleHubTitle[]): Game[] {
  const out: Game[] = [];
  const httpsUrl = (u?: string) => u?.replace(/^http:\/\//i, 'https://');
  for (const t of titles) {
    if (t.type !== 'Game' || !t.pfn || !t.name) continue;
    if (t.devices && !t.devices.includes('PC')) continue;
    // Microsoft sends some image links as http://; the app only loads https
    const img = (type: string) => httpsUrl(t.images?.find((i) => i.type === type)?.url);
    const productId = t.productId ?? t.detail?.productId;
    const store = productId
      ? { kind: 'url' as const, url: `ms-windows-store://pdp/?ProductId=${productId}` }
      : // TitleHub rarely sends the productId; the package family name opens the same Store page
        { kind: 'url' as const, url: `ms-windows-store://pdp/?PFN=${encodeURIComponent(t.pfn)}` };
    out.push({
      id: `xbox:${t.pfn}`,
      platform: 'xbox',
      platformGameId: t.pfn,
      title: t.name,
      installed: false,
      coverUrl: img('Poster') ?? img('BoxArt') ?? httpsUrl(t.displayImage),
      heroUrl: img('SuperHeroArt') ?? img('TitledHeroArt'),
      genres: t.detail?.genres?.length ? normalizeGenres(t.detail.genres) : undefined,
      lastPlayed: t.titleHistory?.lastTimePlayed,
      install: store,
      launch: store
    });
  }
  return out;
}

/** Games from the user's Xbox account, or undefined if not connected. */
export async function fetchXboxLibrary(): Promise<Game[] | undefined> {
  const t = await validToken();
  if (!t) return undefined;
  const x = await xsts(t);
  const res = await fetch(
    `https://titlehub.xboxlive.com/users/xuid(${x.xuid})/titles/titlehistory/decoration/detail,image`,
    { headers: { Authorization: x.auth, 'x-xbl-contract-version': '2', 'Accept-Language': 'pt-PT', Accept: 'application/json' } }
  );
  if (res.status === 401 || res.status === 403) throw new Error('A sessão da Xbox expirou. Volta a ligar a conta em Contas.');
  if (!res.ok) throw new Error(tr('Xbox respondeu {status}', { status: res.status }));
  return xboxFromTitles(((await res.json()) as { titles?: TitleHubTitle[] }).titles ?? []);
}

export async function xboxAccount(): Promise<{ displayName: string } | undefined> {
  const t = await getToken('xbox');
  return t && { displayName: t.displayName };
}

// Microsoft has no endpoint to revoke this token: deleting it from this PC ends the link.
export const logoutXbox = () => setToken('xbox', undefined);
