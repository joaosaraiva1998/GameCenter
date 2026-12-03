import { AccountsStatus, ScanResult } from '../../shared/types';
import { mergeOnline } from './merge';
import { detectSteamId } from '../scanners/steam';
import { epicAccount, fetchEpicLibrary, loginEpic, logoutEpic } from './epic';
import { fetchGogLibrary, gogAccount, loginGog, logoutGog } from './gog';

export { loginSteam } from './steam';

export async function accountsStatus(): Promise<AccountsStatus> {
  return { epic: await epicAccount(), gog: await gogAccount(), steamDetectedId: await detectSteamId() };
}

export async function connect(id: 'epic' | 'gog'): Promise<void> {
  await (id === 'epic' ? loginEpic() : loginGog());
}

export async function disconnect(id: 'epic' | 'gog'): Promise<void> {
  await (id === 'epic' ? logoutEpic() : logoutGog());
}

export async function withOnlineLibrary(r: ScanResult): Promise<ScanResult> {
  const fetcher = r.platform === 'epic' ? fetchEpicLibrary : r.platform === 'gog' ? fetchGogLibrary : undefined;
  if (!fetcher) return r;
  try {
    const online = await fetcher();
    return online ? mergeOnline(r, online) : r;
  } catch (e) {
    return { ...r, notes: [...(r.notes ?? []), `Não consegui ler a biblioteca da conta: ${(e as Error).message}`] };
  }
}
