import { app, safeStorage } from 'electron';
import path from 'node:path';
import { promises as fs } from 'node:fs';

/** OAuth tokens per platform, encrypted with the OS keychain (DPAPI on Windows). */
export interface Token {
  accessToken: string;
  refreshToken: string;
  /** epoch ms */
  expiresAt: number;
  accountId: string;
  displayName: string;
}

export type AccountId = 'epic' | 'gog' | 'xbox' | 'ea' | 'ubisoft' | 'battlenet';
/** Everything secret lives here, never in settings.json: OAuth tokens and the Steam Web API key. */
type Store = Partial<Record<AccountId, Token>> & { steamApiKey?: string };
let memoryOnly: Store | undefined;

const file = () => path.join(app.getPath('userData'), 'accounts.bin');

async function load(): Promise<Store> {
  if (memoryOnly) return memoryOnly;
  let buf: Buffer;
  try {
    buf = await fs.readFile(file());
  } catch {
    return {}; // no accounts yet
  }
  try {
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(buf);
    const s = JSON.parse(result) as Store;
    // The OS changed the key: write it again with the new one
    if (shouldReEncrypt) await save(s).catch(() => undefined);
    return s;
  } catch (e) {
    console.error('[accounts] não consegui desencriptar accounts.bin; volta a ligar as contas', e);
    return {};
  }
}

async function save(s: Store): Promise<void> {
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    // Never write secrets in plain text: keep them for this session only.
    memoryOnly = s;
    return;
  }
  const data = await safeStorage.encryptStringAsync(JSON.stringify(s));
  await fs.mkdir(path.dirname(file()), { recursive: true });
  await fs.writeFile(file(), data);
}

export async function getToken(id: AccountId): Promise<Token | undefined> {
  return (await load())[id];
}

export async function setToken(id: AccountId, t: Token | undefined): Promise<void> {
  const s = await load();
  if (t) s[id] = t;
  else delete s[id];
  await save(s);
}

export async function getSteamApiKey(): Promise<string | undefined> {
  return (await load()).steamApiKey;
}

export async function setSteamApiKey(key: string | undefined): Promise<void> {
  const s = await load();
  if (key) s.steamApiKey = key;
  else delete s.steamApiKey;
  await save(s);
}
