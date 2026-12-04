import { describe, expect, it } from 'vitest';
import { localStatus } from '../src/renderer/src/AccountsDialog';

describe('localStatus', () => {
  it('says when a linked launcher was uninstalled', () => {
    const r = { platform: 'ea' as const, ok: true, notFound: true, games: [] };
    expect(localStatus(r, true).text).toBe('Ligada, mas o launcher já não está instalado neste PC.');
    expect(localStatus(r, false).text).toBe('Não encontrada neste PC.');
  });
});
