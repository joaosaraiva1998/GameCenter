import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => '/tmp' }, safeStorage: {}, BrowserWindow: class {}, session: {} }));

const { parseEpicCode } = await import('../src/main/accounts/epic');
const { parseGogCode } = await import('../src/main/accounts/gog');

describe('browser login codes', () => {
  const code = '0123456789abcdef0123456789abcdef';
  it('Epic: accepts the page JSON, a fragment of it, or just the code', () => {
    expect(parseEpicCode(`{"warning":"Do not share","redirectUrl":"x","authorizationCode":"${code}","sid":null}`)).toBe(code);
    expect(parseEpicCode(`"authorizationCode": "${code}",`)).toBe(code);
    expect(parseEpicCode(`  ${code}\n`)).toBe(code);
    expect(parseEpicCode('{"authorizationCode":null}')).toBeUndefined();
    expect(parseEpicCode('olá')).toBeUndefined();
  });
  it('GOG: accepts the final address or just the code', () => {
    const c = 'AbC-123_xyzAbC-123_xyz';
    expect(parseGogCode(`https://embed.gog.com/on_login_success?origin=client&code=${c}`)).toBe(c);
    expect(parseGogCode(`embed.gog.com/on_login_success?origin=client&code=${c}`)).toBe(c);
    expect(parseGogCode(c)).toBe(c);
    expect(parseGogCode('https://embed.gog.com/on_login_success?origin=client')).toBeUndefined();
  });
});
