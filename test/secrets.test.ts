import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dir = mkdtempSync(path.join(tmpdir(), 'gh-secrets-'));
let encryption = true;
// Fake DPAPI: reversible but not plain text, so a leak in the file would show.
const enc = (s: string) => Buffer.from([...Buffer.from(s, 'utf8')].map((b) => b ^ 0x5a));
vi.mock('electron', () => ({
  app: { getPath: () => dir },
  safeStorage: {
    isAsyncEncryptionAvailable: async () => encryption,
    encryptStringAsync: async (s: string) => enc(s),
    decryptStringAsync: async (b: Buffer) => ({ result: Buffer.from([...b].map((x) => x ^ 0x5a)).toString('utf8'), shouldReEncrypt: false })
  }
}));

const KEY = 'ABCDEF0123456789ABCDEF0123456789';
const settingsFile = path.join(dir, 'settings.json');
const accountsFile = path.join(dir, 'accounts.bin');

beforeEach(() => {
  encryption = true;
  for (const f of [settingsFile, accountsFile]) if (existsSync(f)) rmSync(f);
  vi.resetModules();
});

describe('Steam Web API key', () => {
  it('moves a key from an old settings.json into the encrypted store', async () => {
    writeFileSync(settingsFile, JSON.stringify({ steamApiKey: KEY, favorites: ['a'] }));
    const lib = await import('../src/main/library');
    const s = await lib.getSettings();
    expect(s.steamApiKey).toBeUndefined();
    expect(s.hasSteamApiKey).toBe(true);
    expect(readFileSync(settingsFile, 'utf8')).not.toContain(KEY);
    expect(readFileSync(accountsFile).toString('latin1')).not.toContain(KEY);
    const store = await import('../src/main/accounts/store');
    expect(await store.getSteamApiKey()).toBe(KEY);
  });

  it('saving settings stores a new key encrypted and never returns it', async () => {
    const lib = await import('../src/main/library');
    const out = await lib.saveSettings({ manualGames: [], favorites: [], hidden: [], disabledPlatforms: [], steamApiKey: KEY });
    expect(out.steamApiKey).toBeUndefined();
    expect(out.hasSteamApiKey).toBe(true);
    expect(readFileSync(settingsFile, 'utf8')).not.toContain(KEY);
    // Saving other settings without a key keeps it; '' removes it
    expect((await lib.saveSettings({ ...out, favorites: ['x'] })).hasSteamApiKey).toBe(true);
    expect((await lib.saveSettings({ ...out, steamApiKey: '' })).hasSteamApiKey).toBe(false);
  });

  it('never writes secrets in plain text when encryption is unavailable', async () => {
    encryption = false;
    const store = await import('../src/main/accounts/store');
    await store.setSteamApiKey(KEY);
    expect(existsSync(accountsFile)).toBe(false);
    expect(await store.getSteamApiKey()).toBe(KEY); // only for this session
  });
});
