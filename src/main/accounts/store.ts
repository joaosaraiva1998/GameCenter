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

export type AccountId = 'epic' | 'gog';
type Store = Partial<Record<AccountId, Token>>;

const file = () => path.join(app.getPath('userData'), 'accounts.bin');

async function load(): Promise<Store> {
  let buf: Buffer;
  try {
    buf = await fs.readFile(file());
  } catch {
    return {}; // no accounts yet
  }
  try {
    const json = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(buf) : buf.toString('utf8');
    return JSON.parse(json);
  } catch (e) {
    console.error('[accounts] não consegui desencriptar accounts.bin; volta a ligar as contas', e);
    return {};
  }
}

async function save(s: Store): Promise<void> {
  const json = JSON.stringify(s);
  const data = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(json) : Buffer.from(json, 'utf8');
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
