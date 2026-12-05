import { t as tr } from '../../shared/i18n';
import { Game } from '../../shared/types';
import { gogFromProducts, GogProduct } from '../scanners/gog';
import { openLoginWindow } from './loginWindow';
import { getToken, setToken, Token } from './store';

// Public client credentials of GOG Galaxy, the same ones used by open-source
// launchers such as Heroic (gogdl) and lgogdownloader.
const CLIENT_ID = '46899977096215655';
const CLIENT_SECRET = '9d85c43b1482497dbbce61f6e4aa173a433796eeae2ca8c5f6129f2dc4de46d9';
const REDIRECT_URI = 'https://embed.gog.com/on_login_success?origin=client';
const LOGIN_URL =
  `https://auth.gog.com/auth?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
  '&response_type=code&layout=galaxy';

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user_id: string;
  error_description?: string;
}

async function requestToken(params: Record<string, string>, displayName?: string): Promise<Token> {
  const url = 'https://auth.gog.com/token?' + new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...params });
  const res = await fetch(url);
  const j = (await res.json()) as TokenResponse;
  if (!res.ok || !j.access_token) throw new Error(j.error_description ?? `GOG respondeu ${res.status}`);
  let name = displayName;
  if (!name) {
    try {
      const u = await fetch('https://embed.gog.com/userData.json', { headers: { Authorization: `Bearer ${j.access_token}` } });
      name = ((await u.json()) as { username?: string }).username;
    } catch {
      /* name is cosmetic */
    }
  }
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token,
    expiresAt: Date.now() + j.expires_in * 1000,
    accountId: j.user_id,
    displayName: name ?? 'GOG'
  };
}

export const GOOGLE_IN_WINDOW = 'O Google não deixa entrar em janelas de apps. Continua no navegador.';

/** True for the address GOG ends on after a login, with the code in it. */
export const isGogSuccessUrl = (t: string) => /^(https:\/\/)?embed\.gog\.com\/on_login_success\?\S*\bcode=[\w-]+/.test(t.trim());

// The normal GOG.com login page (layout=galaxy is the compact one made for the Galaxy client window)
export const GOG_BROWSER_LOGIN = LOGIN_URL.replace('&layout=galaxy', '');

/** Accepts the address the browser ends on (…on_login_success?code=…) or just the code. */
export function parseGogCode(text: string): string | undefined {
  const t = text.trim();
  try {
    const code = new URL(t).searchParams.get('code');
    if (code) return code;
  } catch {
    /* not a URL */
  }
  return t.match(/[?&]code=([\w-]+)/)?.[1] ?? t.match(/^[\w-]{20,}$/)?.[0];
}

export async function loginGogWithCode(text: string): Promise<Token> {
  const code = parseGogCode(text);
  if (!code) throw new Error('Não encontrei o código. Copia o endereço completo da página do GOG depois do login.');
  const t = await requestToken({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI });
  await setToken('gog', t);
  return t;
}

export async function loginGog(): Promise<Token> {
  const code = await openLoginWindow({
    url: LOGIN_URL,
    // In-memory session: no cookies or passwords from the login page are kept on disk
    partition: 'gog-login',
    title: tr('Entrar no GOG'),
    capture: (url) => {
      // Google refuses logins inside app windows: hand over to the real browser instead
      if (url.startsWith('https://accounts.google.com/')) throw new Error(GOOGLE_IN_WINDOW);
      if (!url.startsWith('https://embed.gog.com/on_login_success')) return undefined;
      return new URL(url).searchParams.get('code') ?? undefined;
    }
  });
  const t = await requestToken({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI });
  await setToken('gog', t);
  return t;
}

async function validToken(): Promise<Token | undefined> {
  const t = await getToken('gog');
  if (!t) return undefined;
  if (t.expiresAt - Date.now() > 60_000) return t;
  const fresh = await requestToken({ grant_type: 'refresh_token', refresh_token: t.refreshToken }, t.displayName);
  await setToken('gog', fresh);
  return fresh;
}

/** Owned games from the user's GOG account, or undefined if not connected. */
export async function fetchGogLibrary(): Promise<Game[] | undefined> {
  const t = await validToken();
  if (!t) return undefined;
  const res = await fetch('https://embed.gog.com/user/data/games', { headers: { Authorization: `Bearer ${t.accessToken}` } });
  if (res.status === 401) throw new Error('A sessão do GOG expirou. Volta a ligar a conta em Contas.');
  if (!res.ok) throw new Error(tr('GOG respondeu {status}', { status: res.status }));
  const ids = ((await res.json()) as { owned?: number[] }).owned ?? [];

  const products: GogProduct[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const r = await fetch(`https://api.gog.com/products?ids=${ids.slice(i, i + 50).join(',')}`);
    if (r.ok) products.push(...((await r.json()) as GogProduct[]));
  }
  return gogFromProducts(products);
}

export async function gogAccount(): Promise<{ displayName: string } | undefined> {
  const t = await getToken('gog');
  return t && { displayName: t.displayName };
}

export const logoutGog = () => setToken('gog', undefined);
