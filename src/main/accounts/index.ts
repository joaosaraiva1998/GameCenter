import { session } from 'electron';
import { AccountsStatus, ScanResult } from '../../shared/types';
import { applyEpicVersions, mergeOnline } from './merge';
import { detectSteamId } from '../scanners/steam';
import { EPIC_BROWSER_LOGIN, epicAccount, fetchEpicLatestVersions, fetchEpicLibrary, loginEpic, loginEpicWithCode, logoutEpic } from './epic';
import { fetchGogLibrary, GOG_BROWSER_LOGIN, gogAccount, loginGog, loginGogWithCode, logoutGog } from './gog';

export { loginSteam } from './steam';

export async function accountsStatus(): Promise<AccountsStatus> {
  return { epic: await epicAccount(), gog: await gogAccount(), steamDetectedId: await detectSteamId() };
}

export async function connect(id: 'epic' | 'gog'): Promise<void> {
  await (id === 'epic' ? loginEpic() : loginGog());
}

export const browserLoginUrl = (id: 'epic' | 'gog') => (id === 'epic' ? EPIC_BROWSER_LOGIN : GOG_BROWSER_LOGIN);

export async function connectWithCode(id: 'epic' | 'gog', text: string): Promise<void> {
  await (id === 'epic' ? loginEpicWithCode(text) : loginGogWithCode(text));
}

export async function disconnect(id: 'epic' | 'gog'): Promise<void> {
  await (id === 'epic' ? logoutEpic() : logoutGog());
  await clearLoginData(id);
}

/** Wipes anything the login pages may have stored (also from older versions that kept it on disk). */
export async function clearLoginData(id: 'epic' | 'gog'): Promise<void> {
  const s = session.fromPartition(`${id}-login`);
  await s.clearStorageData().catch(() => undefined);
  await s.clearCache().catch(() => undefined);
}

export async function withOnlineLibrary(r: ScanResult): Promise<ScanResult> {
  const fetcher = r.platform === 'epic' ? fetchEpicLibrary : r.platform === 'gog' ? fetchGogLibrary : undefined;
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
    }
    return out;
  } catch (e) {
    return { ...r, notes: [...(r.notes ?? []), `Não consegui ler a biblioteca da conta: ${(e as Error).message}`] };
  }
}
