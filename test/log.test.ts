import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ app: { getPath: () => '/tmp', getVersion: () => '0.0.0' } }));
const { redact } = await import('../src/main/log');

describe('log file never keeps secrets', () => {
  it('masks tokens, codes, keys and emails', () => {
    const out = redact(
      'GET https://embed.gog.com/on_login_success?origin=client&code=AbC123 {"access_token":"eyJabc","refresh_token":"r1"} Authorization: Bearer abc.def x-webapi-key=0123456789ABCDEF joao@gmail.com'
    );
    expect(out).not.toMatch(/AbC123|eyJabc|"r1"|abc\.def|0123456789ABCDEF|joao@/);
    expect(out).toContain('j***@gmail.com');
    expect(out).toContain('code=***');
  });
  it('masks tokens inside printed objects, Epic tokens and Steam keys', () => {
    const out = redact("{ access_token: 'eg1~abc.def', refresh_token: 'xyz', ok: true } key 0123456789abcdef0123456789ABCDEF");
    expect(out).not.toMatch(/eg1~|xyz|0123456789abcdef/);
    expect(out).toContain('ok: true');
  });
  it('keeps normal messages readable', () => {
    expect(redact('[accounts] Error: Login cancelado')).toBe('[accounts] Error: Login cancelado');
  });
});
