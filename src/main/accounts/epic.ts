import { t as tr } from '../../shared/i18n';
import { Game } from '../../shared/types';
import { epicGameFromCatalog, CatalogItem } from '../scanners/epic';
import { openLoginWindow } from './loginWindow';
import { getToken, setToken, Token } from './store';

// Public client credentials of the Epic Games Launcher, the same ones used by
// open-source launchers such as Legendary and Heroic.
const CLIENT_ID = '34a02cf8f4414e29b15921876da36f9a';
const CLIENT_SECRET = 'daafbccc737745039dffe53d94fc76cf';
const OAUTH = 'https://account-public-service-prod03.ol.epicgames.com/account/api/oauth/token';
const LIBRARY = 'https://library-service.live.use1a.on.epicgames.com/library/api/public/items';
const CATALOG = 'https://catalog-public-service-prod06.ol.epicgames.com/catalog/api/shared/namespace';
const REDIRECT = `https://www.epicgames.com/id/api/redirect?clientId=${CLIENT_ID}&responseType=code`;
const LOGIN_URL = `https://www.epicgames.com/id/login?redirectUrl=${encodeURIComponent(REDIRECT)}`;

interface TokenResponse {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  account_id: string;
  displayName: string;
  errorMessage?: string;
}

async function requestToken(params: Record<string, string>): Promise<Token> {
  const res = await fetch(OAUTH, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({ ...params, token_type: 'eg1' })
  });
  const j = (await res.json()) as TokenResponse;
  if (!res.ok || !j.access_token) throw new Error(j.errorMessage ?? `Epic respondeu ${res.status}`);
  return {
    accessToken: j.access_token,
    refreshToken: j.refresh_token,
    expiresAt: Date.now() + j.expires_in * 1000,
    accountId: j.account_id,
    displayName: j.displayName
  };
}

/** Login page to open in the user's browser; it ends on a page that shows the code. */
export const EPIC_BROWSER_LOGIN = LOGIN_URL;

/** Accepts the whole JSON the redirect page shows, or just the code. */
export function parseEpicCode(text: string): string | undefined {
  const t = text.trim();
  try {
    const j = JSON.parse(t) as { authorizationCode?: string | null };
    if (j.authorizationCode) return j.authorizationCode;
  } catch {
    /* not JSON */
  }
  return t.match(/"authorizationCode"\s*:\s*"([0-9a-f]{32})"/i)?.[1] ?? t.match(/^[0-9a-f]{32}$/i)?.[0];
}

export async function loginEpicWithCode(text: string): Promise<Token> {
  const code = parseEpicCode(text);
  if (!code) throw new Error('Não encontrei o código. Copia o valor de "authorizationCode" da página da Epic.');
  const t = await requestToken({ grant_type: 'authorization_code', code });
  await setToken('epic', t);
  return t;
}

export async function loginEpic(): Promise<Token> {
  const code = await openLoginWindow({
    url: LOGIN_URL,
    // In-memory session: no cookies or passwords from the login page are kept on disk
    partition: 'epic-login',
    title: tr('Entrar na Epic Games'),
    capture: async (url, win) => {
      if (!url.startsWith('https://www.epicgames.com/id/api/redirect')) return undefined;
      const text: string = await win.webContents.executeJavaScript('document.body.innerText');
      const j = JSON.parse(text) as { authorizationCode?: string | null };
      return j.authorizationCode ?? undefined;
    }
  });
  const t = await requestToken({ grant_type: 'authorization_code', code });
  await setToken('epic', t);
  return t;
}

async function validToken(): Promise<Token | undefined> {
  const t = await getToken('epic');
  if (!t) return undefined;
  if (t.expiresAt - Date.now() > 60_000) return t;
  const fresh = await requestToken({ grant_type: 'refresh_token', refresh_token: t.refreshToken });
  await setToken('epic', fresh);
  return fresh;
}

interface LibraryRecord {
  namespace: string;
  catalogItemId: string;
  appName: string;
  sandboxName?: string;
}

async function getJson<T>(url: string, token: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 401) throw new Error('A sessão da Epic expirou. Volta a ligar a conta em Contas.');
  if (!res.ok) throw new Error(tr('Epic respondeu {status}', { status: res.status }));
  return (await res.json()) as T;
}

/** Owned games from the user's Epic account, or undefined if not connected. */
export async function fetchEpicLibrary(): Promise<Game[] | undefined> {
  const t = await validToken();
  if (!t) return undefined;

  const records: LibraryRecord[] = [];
  let cursor: string | undefined;
  do {
    const url = `${LIBRARY}?includeMetadata=true${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const j = await getJson<{ records: LibraryRecord[]; responseMetadata?: { nextCursor?: string } }>(url, t.accessToken);
    records.push(...j.records);
    cursor = j.responseMetadata?.nextCursor;
  } while (cursor);

  const wanted = records.filter((r) => r.namespace !== 'ue' && r.appName && r.sandboxName !== 'Private');
  const games: Game[] = [];
  let i = 0;
  const worker = async () => {
    while (i < wanted.length) {
      const r = wanted[i++];
      try {
        const url = `${CATALOG}/${r.namespace}/bulk/items?id=${r.catalogItemId}&includeDLCDetails=true&includeMainGameDetails=true&country=PT&locale=pt-PT`;
        const j = await getJson<Record<string, CatalogItem>>(url, t.accessToken);
        const item = j[r.catalogItemId];
        const g = item && epicGameFromCatalog({ ...item, releaseInfo: [{ appId: r.appName }] });
        if (g) games.push(g);
      } catch {
        /* skip items whose metadata can't be read */
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return games;
}

export async function epicAccount(): Promise<{ displayName: string } | undefined> {
  const t = await getToken('epic');
  return t && { displayName: t.displayName };
}

/** Ends the session at Epic too (best effort), then forgets it on this PC. */
export async function logoutEpic(): Promise<void> {
  const t = await getToken('epic');
  if (t) {
    await fetch(`https://account-public-service-prod03.ol.epicgames.com/account/api/oauth/sessions/kill/${t.accessToken}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${t.accessToken}` }
    }).catch(() => undefined);
  }
  await setToken('epic', undefined);
}

const ASSETS = 'https://launcher-public-service-prod06.ol.epicgames.com/launcher/api/public/assets/Windows?label=Live';

/** Latest build version per appName from the Epic launcher service, or undefined if not connected. */
export async function fetchEpicLatestVersions(): Promise<Map<string, string> | undefined> {
  const t = await validToken();
  if (!t) return undefined;
  const assets = await getJson<{ appName: string; buildVersion: string }[]>(ASSETS, t.accessToken);
  return new Map(assets.map((a) => [a.appName, a.buildVersion]));
}

/** Minutes played per appName, from the Epic account (what the launcher shows in the library). */
export async function fetchEpicPlaytime(): Promise<Map<string, number> | undefined> {
  const t = await validToken();
  if (!t) return undefined;
  const list = await getJson<{ artifactId: string; totalTime: number }[]>(
    `https://library-service.live.use1a.on.epicgames.com/library/api/public/playtime/account/${encodeURIComponent(t.accountId)}/all`,
    t.accessToken
  );
  return new Map(list.filter((p) => p.artifactId && p.totalTime > 0).map((p) => [p.artifactId, Math.round(p.totalTime / 60)]));
}
