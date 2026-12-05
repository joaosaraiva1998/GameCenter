import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const dir = mkdtempSync(path.join(tmpdir(), 'gh-log-'));
vi.mock('electron', () => ({ app: { getPath: () => dir, getVersion: () => '0.0.0', on: () => undefined } }));
const { log, startLogging, logDir, logFile } = await import('../src/main/log');

describe('the log file stays small and is managed by the app', () => {
  it('removes stray files, cuts long lines, collapses repeats and rotates at 512 KB', () => {
    mkdirSync(logDir(), { recursive: true });
    writeFileSync(path.join(logDir(), 'velho.txt'), 'x');
    startLogging();
    expect(readdirSync(logDir())).toEqual(['game-hub.log']);

    log.info('ab '.repeat(5000));
    const lines = readFileSync(logFile(), 'utf8').trim().split('\n');
    expect(lines.at(-1)!.length).toBeLessThan(2100);

    for (let i = 0; i < 3; i++) log.info('Entrar no GOG → https://exemplo');
    log.info('outra');
    const text = readFileSync(logFile(), 'utf8');
    expect(text.match(/Entrar no GOG/g)).toHaveLength(1);
    expect(text).toContain('repetiu-se mais 2×');

    for (let i = 0; i < 400; i++) log.info(`linha ${i} ` + 'ab '.repeat(630));
    expect(readdirSync(logDir()).sort()).toEqual(['game-hub.log', 'game-hub.old.log']);
    expect(statSync(logFile()).size).toBeLessThan(600 * 1024);
    expect(statSync(path.join(logDir(), 'game-hub.old.log')).size).toBeLessThan(600 * 1024);
  });
});
