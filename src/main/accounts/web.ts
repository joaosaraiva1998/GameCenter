import { session, type Session } from 'electron';
import { t as tr } from '../../shared/i18n';
import { Game } from '../../shared/types';
import { battlenetCode } from '../scanners/battlenet';
import { openLoginWindow } from './loginWindow';
import { getToken, setToken, Token } from './store';

/**
 * EA, Ubisoft and Battle.net have no public login for other apps. As other open-source
 * libraries do (Playnite, GOG Galaxy plugins), the user signs in on the official page in a
 * window of the app, and the library is then read with that web session. The session lives
 * in its own partition of the app (cookies encrypted by Windows, like Chrome's); "Desligar"
 * wipes it. Passwords are typed into the platform's page, never into the app.
 */
export type WebAccountId = 'ea' | 'ubisoft' | 'battlenet';

export const webPartition = (id: WebAccountId) => `persist:${id}-web`;

function webSession(id: WebAccountId): Session {
  const ses = session.fromPartition(webPartition(id));
  // Same plain Chrome user agent as the login window, for the requests made with this session
  ses.setUserAgent(ses.getUserAgent().replace(/ Electron\/\S+/, '').replace(/ game-?(center|hub)\/\S+/i, ''));
  return ses;
}

const marker = (accountId: string, displayName: string, extra: Partial<Token> = {}): Token => ({
  accessToken: '',
  refreshToken: '',
  expiresAt: 0,
  accountId,
  displayName,
  ...extra
});

/**
 * Google refuses logins inside app windows, and these three platforms have no browser login that
 * could hand the access back to the app: say so, and to use the platform's own email and password.
 */
export const googleInWindow = (name: string) =>
  new Error(tr('A Google não deixa entrar em janelas de apps, e a {name} não tem login pelo navegador que passe o acesso à app. Entra com o email e a palavra-passe da tua conta {name}. Se a criaste com a Google, define primeiro uma palavra-passe no site da {name} (segurança da conta).', { name }));
const isGoogle = (url: string) => url.startsWith('https://accounts.google.com/');

const expired = (name: string) => new Error(tr('A sessão da {name} expirou. Volta a entrar em Contas.', { name }));

/** Normalised title, to match account games with the ones found on the PC. */
export const titleKey = (t: string) =>
  t
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// ---------------------------------------------------------------- EA

const EA_TOKEN_URL = 'https://accounts.ea.com/connect/auth?client_id=ORIGIN_JS_SDK&response_type=token&redirect_uri=nucleus:rest&prompt=none';
const EA_GRAPHQL = 'https://service-aggregation-layer.juno.ea.com/graphql';
const EA_OWNED = `query {
  me {
    ownedGameProducts(locale: "DEFAULT", entitlementEnabled: true, storefronts: [EA], type: [DIGITAL_FULL_GAME, PACKAGED_FULL_GAME], platforms: [PC], paging: { limit: 9999 }) {
      items { originOfferId product { id name gameSlug } }
    }
  }
}`;

/** Fresh EA access token from the signed-in web session, or undefined when signed out. */
async function eaAccessToken(ses: Session): Promise<{ token: string; expiresIn: number } | undefined> {
  const res = await ses.fetch(EA_TOKEN_URL);
  const j = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number | string; error?: string };
  return j.access_token ? { token: j.access_token, expiresIn: Number(j.expires_in) || 3600 } : undefined;
}

export interface EaOwnedItem {
  originOfferId?: string;
  product?: { id?: string; name?: string; gameSlug?: string };
}

export function eaGamesFromOwned(items: EaOwnedItem[]): Game[] {
  const seen = new Set<string>();
  const out: Game[] = [];
  for (const it of items) {
    const name = it.product?.name?.trim();
    const offer = it.originOfferId;
    if (!name || !offer || seen.has(titleKey(name))) continue;
    seen.add(titleKey(name));
    out.push({
      id: `ea:${offer}`,
      platform: 'ea',
      platformGameId: offer,
      title: name,
      installed: false,
      // The EA app ignores game/download; launch with autoDownload offers to download it instead
      install: { kind: 'url', url: `origin2://game/launch?offerIds=${encodeURIComponent(offer)}&autoDownload=1` },
      launch: { kind: 'url', url: `origin2://game/launch?offerIds=${encodeURIComponent(offer)}` }
    });
  }
  return out;
}

async function loginEa(): Promise<void> {
  const ses = webSession('ea');
  await openLoginWindow({
    url: 'https://www.ea.com/login',
    partition: webPartition('ea'),
    title: tr('Entrar na EA'),
    poll: 1500,
    capture: async (url) => {
      if (isGoogle(url)) throw googleInWindow('EA');
      if (!/^https:\/\/([\w-]+\.)*ea\.com\//.test(url) || /\/login|signin|\/connect\/auth/.test(url)) return undefined;
      return (await eaAccessToken(ses)) ? 'ok' : undefined;
    }
  });
  await setToken('ea', marker('ea', 'EA'));
}

async function fetchEaLibrary(): Promise<Game[] | undefined> {
  if (!(await getToken('ea'))) return undefined;
  const ses = webSession('ea');
  const tok = await eaAccessToken(ses);
  if (!tok) throw expired('EA');
  const res = await ses.fetch(EA_GRAPHQL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok.token}` },
    body: JSON.stringify({ query: EA_OWNED })
  });
  if (res.status === 401 || res.status === 403) throw expired('EA');
  if (!res.ok) throw new Error(tr('A EA respondeu {status}', { status: res.status }));
  const j = (await res.json()) as { data?: { me?: { ownedGameProducts?: { items?: EaOwnedItem[] } } }; errors?: { message?: string }[] };
  const items = j.data?.me?.ownedGameProducts?.items;
  if (!items) throw new Error(tr('A EA não devolveu a biblioteca ({error})', { error: j.errors?.[0]?.message ?? '—' }));
  return eaGamesFromOwned(items);
}

// ---------------------------------------------------------------- Ubisoft

// appId of the Ubisoft Connect website login, and of the Ubisoft Connect PC app the API accepts
const UBI_LOGIN_APP = '1068ef52-dfd2-4e62-8ac9-37a47e6c0b78';
const UBI_APP = 'f68a4bb5-608a-4ff2-8123-be8ef797e0a6';
const UBI_LOGIN_URL = `https://connect.ubisoft.com/login?appId=${UBI_LOGIN_APP}`;
const UBI_SESSIONS = 'https://public-ubiservices.ubi.com/v2/profiles/sessions';
const UBI_ENTITLEMENTS = 'https://api-ubiservices.ubi.com/v1/profiles/me/global/ubiconnect/entitlement/api/entitlements';
const UBI_GRAPHQL = 'https://public-ubiservices.ubi.com/v1/profiles/me/uplay/graphql';

interface UbiSession {
  ticket: string;
  sessionId: string;
  userId?: string;
  name?: string;
}

/** Reads the session the Ubisoft website keeps in its page storage after a login. */
const READ_UBI_SESSION = `(() => {
  for (const k of ['PRODloginData', 'loginData', 'PRODOverlayConnectLoginData']) {
    try {
      const v = JSON.parse(localStorage.getItem(k) || 'null');
      const s = v && (v.payload || v);
      if (s && s.ticket && s.sessionId) return JSON.stringify({ ticket: s.ticket, sessionId: s.sessionId, userId: s.userId || s.user_id, name: s.nameOnPlatform || s.username });
    } catch {}
  }
  return '';
})()`;

export function parseUbiSession(text: string): UbiSession | undefined {
  try {
    const s = JSON.parse(text) as UbiSession;
    return s.ticket && s.sessionId ? s : undefined;
  } catch {
    return undefined;
  }
}

const ubiHeaders = (s: UbiSession) => ({
  Authorization: `Ubi_v1 t=${s.ticket}`,
  'Ubi-SessionId': s.sessionId,
  'Ubi-AppId': UBI_APP,
  'Ubi-LocaleCode': 'en-US',
  'Content-Type': 'application/json'
});

/** Swaps the website ticket for one the library API accepts. */
async function ubiSwap(s: UbiSession): Promise<UbiSession> {
  const res = await fetch(UBI_SESSIONS, { method: 'POST', headers: ubiHeaders(s), body: '{}' });
  if (!res.ok) throw expired('Ubisoft');
  const j = (await res.json()) as { ticket?: string; sessionId?: string; userId?: string; nameOnPlatform?: string };
  if (!j.ticket) throw expired('Ubisoft');
  return { ticket: j.ticket, sessionId: j.sessionId ?? s.sessionId, userId: j.userId ?? s.userId, name: j.nameOnPlatform ?? s.name };
}

/** Opens the Ubisoft login (visible for a new login, hidden to renew) and returns its session. */
function ubiLoginWindow(show: boolean): Promise<string> {
  return openLoginWindow({
    url: UBI_LOGIN_URL,
    partition: webPartition('ubisoft'),
    title: tr('Entrar na Ubisoft'),
    poll: 1000,
    show,
    timeout: show ? undefined : 20_000,
    capture: async (url, win) => {
      if (isGoogle(url)) throw googleInWindow('Ubisoft');
      if (!url.startsWith('https://connect.ubisoft.com/')) return undefined;
      const v = (await win.webContents.executeJavaScript(READ_UBI_SESSION).catch(() => '')) as string;
      return v || undefined;
    }
  });
}

async function saveUbi(s: UbiSession): Promise<void> {
  await setToken('ubisoft', marker(s.userId ?? 'ubisoft', s.name ?? 'Ubisoft', { accessToken: s.ticket, refreshToken: s.sessionId, expiresAt: Date.now() + 2 * 3600_000 }));
}

async function loginUbisoft(): Promise<void> {
  const s = parseUbiSession(await ubiLoginWindow(true));
  if (!s) throw new Error(tr('Não consegui ler a sessão da Ubisoft. Tenta outra vez.'));
  await saveUbi(await ubiSwap(s).catch(() => s));
}

interface UbiEntitlement {
  spaceId?: string;
  productId?: string | number;
  accessLevel?: string;
  type?: string;
  availability?: string;
}

/** Owned games only: no DLC, shared, trial or expired entitlements; one per spaceId. */
export function ownedUbiEntitlements(payload: unknown): UbiEntitlement[] {
  const p = payload as { entitlements?: UbiEntitlement[] | { nodes?: UbiEntitlement[] }; nodes?: UbiEntitlement[] } | UbiEntitlement[];
  const list: UbiEntitlement[] = Array.isArray(p)
    ? p
    : Array.isArray(p?.entitlements)
      ? p.entitlements
      : (p?.entitlements as { nodes?: UbiEntitlement[] })?.nodes ?? p?.nodes ?? [];
  const bySpace = new Map<string, UbiEntitlement>();
  for (const e of list) {
    const lc = (v?: string) => (v ?? '').toLowerCase();
    if (!e?.spaceId || (e.accessLevel && lc(e.accessLevel) !== 'owned') || (e.type && lc(e.type) !== 'game') || lc(e.availability) === 'expired') continue;
    if (!bySpace.has(e.spaceId)) bySpace.set(e.spaceId, e);
  }
  return [...bySpace.values()];
}

export function ubisoftGamesFrom(owned: UbiEntitlement[], names: Map<string, string>): Game[] {
  return owned.flatMap((e): Game[] => {
    const title = names.get(e.spaceId!);
    if (!title) return [];
    const id = e.productId != null ? String(e.productId) : e.spaceId!;
    return [
      {
        id: `ubisoft:${id}`,
        platform: 'ubisoft',
        platformGameId: id,
        title,
        installed: false,
        install: e.productId != null ? { kind: 'url', url: `uplay://install/${e.productId}` } : { kind: 'url', url: 'uplay://' }
      }
    ];
  });
}

async function validUbi(): Promise<UbiSession | undefined> {
  const t = await getToken('ubisoft');
  if (!t) return undefined;
  const saved: UbiSession = { ticket: t.accessToken, sessionId: t.refreshToken, userId: t.accountId, name: t.displayName };
  if (t.accessToken && t.expiresAt - Date.now() > 60_000) return saved;
  // Renew with the saved web session, in a hidden window (no typing needed while it lasts)
  const fresh = parseUbiSession(await ubiLoginWindow(false).catch(() => ''));
  if (!fresh) throw expired('Ubisoft');
  const s = await ubiSwap(fresh).catch(() => fresh);
  await saveUbi({ ...s, name: s.name ?? saved.name });
  return s;
}

async function fetchUbisoftLibrary(): Promise<Game[] | undefined> {
  const s = await validUbi();
  if (!s) return undefined;
  const res = await fetch(UBI_ENTITLEMENTS, { headers: ubiHeaders(s) });
  if (res.status === 401 || res.status === 403) {
    await setToken('ubisoft', { ...(await getToken('ubisoft'))!, expiresAt: 0 }); // renew next time
    throw expired('Ubisoft');
  }
  if (!res.ok) throw new Error(tr('A Ubisoft respondeu {status}', { status: res.status }));
  const owned = ownedUbiEntitlements(await res.json());
  const names = new Map<string, string>();
  for (let i = 0; i < owned.length; i += 120) {
    const r = await fetch(UBI_GRAPHQL, {
      method: 'POST',
      headers: ubiHeaders(s),
      body: JSON.stringify({
        query: 'query GetOwnedGames($spaceIds: [String!]) { games(spaceIds: $spaceIds) { id spaceId name } }',
        variables: { spaceIds: owned.slice(i, i + 120).map((e) => e.spaceId) }
      })
    });
    if (!r.ok) continue;
    const j = (await r.json()) as { data?: { games?: { spaceId?: string; name?: string }[] } };
    for (const g of j.data?.games ?? []) if (g.spaceId && g.name) names.set(g.spaceId, g.name);
  }
  return ubisoftGamesFrom(owned, names);
}

// ---------------------------------------------------------------- Battle.net

const BNET = 'https://account.battle.net';

export interface BnetGameAccount {
  titleId?: number;
  localizedGameName?: string;
}

export function battlenetGamesFrom(accounts: BnetGameAccount[], classic: { localizedGameName?: string }[]): Game[] {
  const byId = new Map<string, Game>();
  for (const a of [...accounts, ...classic]) {
    const name = a.localizedGameName?.trim();
    if (!name) continue;
    const code = battlenetCode(name);
    const id = code ?? ('titleId' in a && a.titleId ? String(a.titleId) : titleKey(name));
    if (byId.has(id)) continue; // e.g. several World of Warcraft accounts
    byId.set(id, {
      id: `battlenet:${id}`,
      platform: 'battlenet',
      platformGameId: id,
      title: name,
      installed: false,
      install: code ? { kind: 'url', url: `battlenet://${code}` } : { kind: 'url', url: 'battlenet://' }
    });
  }
  return [...byId.values()];
}

async function bnetJson<T>(ses: Session, path: string): Promise<T | undefined> {
  const res = await ses.fetch(BNET + path, { headers: { Accept: 'application/json' } });
  if (!res.ok) return undefined;
  return (await res.json().catch(() => undefined)) as T | undefined;
}

async function bnetSignedIn(ses: Session): Promise<boolean> {
  // Visiting the account page renews the sign-in cookie, as the website does
  await ses.fetch(`${BNET}/oauth2/authorization/account-settings`).catch(() => undefined);
  return (await bnetJson<{ authenticated?: boolean }>(ses, '/api/'))?.authenticated === true;
}

async function loginBattlenet(): Promise<void> {
  const ses = webSession('battlenet');
  await openLoginWindow({
    url: `${BNET}/login`,
    partition: webPartition('battlenet'),
    title: tr('Entrar na Battle.net'),
    capture: async (url) => {
      if (isGoogle(url)) throw googleInWindow('Battle.net');
      if (!/^https:\/\/([\w-]+\.)?account\.battle\.net\/(overview|home|$)/.test(url)) return undefined;
      return (await bnetSignedIn(ses)) ? 'ok' : undefined;
    }
  });
  await setToken('battlenet', marker('battlenet', 'Battle.net'));
}

async function fetchBattlenetLibrary(): Promise<Game[] | undefined> {
  if (!(await getToken('battlenet'))) return undefined;
  const ses = webSession('battlenet');
  if (!(await bnetSignedIn(ses))) throw expired('Battle.net');
  const games = await bnetJson<{ gameAccounts?: BnetGameAccount[] }>(ses, '/api/games-and-subs');
  if (!games) throw new Error(tr('A Battle.net não devolveu a biblioteca.'));
  const classic = await bnetJson<{ classicGames?: { localizedGameName?: string }[] }>(ses, '/api/classic-games');
  return battlenetGamesFrom(games.gameAccounts ?? [], classic?.classicGames ?? []);
}

// ---------------------------------------------------------------- shared

export const WEB_ACCOUNTS = {
  ea: { login: loginEa, fetch: fetchEaLibrary },
  ubisoft: { login: loginUbisoft, fetch: fetchUbisoftLibrary },
  battlenet: { login: loginBattlenet, fetch: fetchBattlenetLibrary }
} satisfies Record<WebAccountId, unknown>;

export async function webAccount(id: WebAccountId): Promise<{ displayName: string } | undefined> {
  const t = await getToken(id);
  return t && { displayName: t.displayName };
}

/** Forgets the account and wipes the web session (cookies, storage, cache). */
export async function logoutWeb(id: WebAccountId): Promise<void> {
  await setToken(id, undefined);
  const s = session.fromPartition(webPartition(id));
  await s.clearStorageData().catch(() => undefined);
  await s.clearCache().catch(() => undefined);
}
