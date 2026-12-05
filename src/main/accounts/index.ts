import { t as tr } from '../../shared/i18n';
import { session } from 'electron';
import { AccountsStatus, ScanResult } from '../../shared/types';
import { applyEpicVersions, mergeOnline } from './merge';
import { detectSteamId } from '../scanners/steam';
import { EPIC_BROWSER_LOGIN, epicAccount, fetchEpicLatestVersions, fetchEpicLibrary, fetchEpicPlaytime, loginEpic, loginEpicWithCode, logoutEpic } from './epic';
import { fetchGogLibrary, GOG_BROWSER_LOGIN, gogAccount, loginGog, loginGogWithCode, logoutGog } from './gog';
import { fetchXboxLibrary, loginXbox, loginXboxWithCode, logoutXbox, XBOX_BROWSER_LOGIN, xboxAccount } from './xbox';
import type { AccountId } from './store';
import { logoutWeb, WEB_ACCOUNTS, webAccount } from './web';

export { loginSteam } from './steam';

async function noBrowserLogin(): Promise<void> {
  throw new Error('Esta plataforma só entra numa janela da app.');
}

export async function accountsStatus(): Promise<AccountsStatus> {
  return {
    epic: await epicAccount(),
    gog: await gogAccount(),
    xbox: await xboxAccount(),
    ea: await webAccount('ea'),
    ubisoft: await webAccount('ubisoft'),
    battlenet: await webAccount('battlenet'),
    steamDetectedId: await detectSteamId()
  };
}

const ACCOUNTS = {
  epic: { login: loginEpic, url: EPIC_BROWSER_LOGIN, withCode: loginEpicWithCode, logout: logoutEpic },
  gog: { login: loginGog, url: GOG_BROWSER_LOGIN, withCode: loginGogWithCode, logout: logoutGog },
  xbox: { login: loginXbox, url: XBOX_BROWSER_LOGIN, withCode: loginXboxWithCode, logout: logoutXbox },
  // Only in an app window: their login can't be handed over from the browser
  ea: { login: WEB_ACCOUNTS.ea.login, url: undefined, withCode: noBrowserLogin, logout: () => logoutWeb('ea') },
  ubisoft: { login: WEB_ACCOUNTS.ubisoft.login, url: undefined, withCode: noBrowserLogin, logout: () => logoutWeb('ubisoft') },
  battlenet: { login: WEB_ACCOUNTS.battlenet.login, url: undefined, withCode: noBrowserLogin, logout: () => logoutWeb('battlenet') }
} satisfies Record<AccountId, unknown>;

export const isAccountId = (id: unknown): id is AccountId => typeof id === 'string' && Object.hasOwn(ACCOUNTS, id);

export async function connect(id: AccountId): Promise<void> {
  await ACCOUNTS[id].login();
}

export const browserLoginUrl = (id: AccountId) => ACCOUNTS[id].url;

export async function connectWithCode(id: AccountId, text: string): Promise<void> {
  await ACCOUNTS[id].withCode(text);
}

export async function disconnect(id: AccountId): Promise<void> {
  await ACCOUNTS[id].logout();
  await clearLoginData(id);
}

/** Wipes anything the login pages may have stored (also from older versions that kept it on disk). */
export async function clearLoginData(id: AccountId): Promise<void> {
  const s = session.fromPartition(`${id}-login`);
  await s.clearStorageData().catch(() => undefined);
  await s.clearCache().catch(() => undefined);
}

export async function withOnlineLibrary(r: ScanResult): Promise<ScanResult> {
  const fetcher = { epic: fetchEpicLibrary, gog: fetchGogLibrary, xbox: fetchXboxLibrary, ea: WEB_ACCOUNTS.ea.fetch, ubisoft: WEB_ACCOUNTS.ubisoft.fetch, battlenet: WEB_ACCOUNTS.battlenet.fetch }[r.platform as AccountId] as (() => Promise<import('../../shared/types').Game[] | undefined>) | undefined;
  if (!fetcher) return r;
  try {
    const online = await fetcher();
    let out = online ? mergeOnline(r, online) : r;
    if (r.platform === 'epic' && online) {
      try {
        const latest = await fetchEpicLatestVersions();
        if (latest) out = applyEpicVersions(out, latest);
      } catch (e) {
        console.error('[accounts] não consegui ver as versões da Epic', e);
      }
      try {
        const played = await fetchEpicPlaytime();
        if (played) out = { ...out, games: out.games.map((g) => (played.has(g.platformGameId) ? { ...g, playtimeMinutes: played.get(g.platformGameId) } : g)) };
      } catch (e) {
        console.error('[accounts] não consegui ver o tempo de jogo da Epic', e);
      }
    }
    return out;
  } catch (e) {
    return { ...r, notes: [...(r.notes ?? []), tr('Não consegui ler a biblioteca da conta: {error}', { error: tr((e as Error).message) })] };
  }
}
