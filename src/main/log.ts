import { app } from 'electron';
import path from 'node:path';
import { appendFileSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { format } from 'node:util';

/**
 * The app's log file, for finding errors: <userData>\logs\game-hub.log. It stays small and
 * is managed by the app: at 512 KB it becomes game-hub.old.log (replacing the older one), so
 * the logs never take more than about 1 MB; anything else in the folder is removed. Lines are
 * cut at 2 KB and the same line repeated within seconds is written once, with a count. Secrets
 * never get in: tokens, codes and keys are masked before anything is written.
 */
const MAX_BYTES = 512 * 1024;

export const logDir = () => path.join(app.getPath('userData'), 'logs');
export const logFile = () => path.join(logDir(), 'game-hub.log');

/** Masks anything that looks like a credential. */
export function redact(text: string): string {
  return text
    .replace(/\b(access_token|refresh_token|id_token|code|token|key|apikey|api_key|password|secret|exchange_code)=([^&\s"']+)/gi, '$1=***')
    .replace(/"(access_token|refresh_token|accessToken|refreshToken|authorizationCode|steamApiKey|password|code|Token)"\s*:\s*"[^"]*"/g, '"$1":"***"')
    .replace(/\b(Bearer|basic|XBL3\.0 x=)\s*[\w.~+/=;-]+/gi, '$1 ***')
    // util.format prints objects as { access_token: 'x' }
    .replace(/\b(access_token|refresh_token|id_token|accessToken|refreshToken|authorizationCode|steamApiKey|apiKey|password|code|token|Token)\b(['"]?\s*:\s*)(['"])[^'"]*\3/g, '$1$2$3***$3')
    .replace(/\beg1~[\w.~+/=-]+/g, '***') // Epic tokens
    .replace(/\b[A-Fa-f0-9]{32}\b/g, '***') // Steam Web API keys
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, '***')
    .replace(/([\w.+-])[\w.+-]*@([\w-]+\.[\w.-]+)/g, '$1***@$2');
}

let ready = false;
/** Size of the log file, kept in memory so writing a line doesn't have to ask the disk */
let size = 0;

function fileSize(f: string): number {
  try {
    return statSync(f).size;
  } catch {
    return 0;
  }
}

/** The last line written, so the same message repeated within a few seconds is written once */
let last = { text: '', at: 0, repeats: 0 };
const REPEAT_MS = 5000;
const MAX_LINE = 2000;

function append(line: string): void {
  const f = logFile();
  if (size > MAX_BYTES) {
    renameSync(f, path.join(logDir(), 'game-hub.old.log'));
    size = 0;
  }
  appendFileSync(f, line, 'utf8');
  size += Buffer.byteLength(line);
}

function flushRepeats(): void {
  if (last.repeats > 0) append(`${new Date().toISOString()} [info] (a linha anterior repetiu-se mais ${last.repeats}×)\n`);
  last.repeats = 0;
}

function write(level: string, args: unknown[]): void {
  if (!ready) return;
  try {
    const raw = redact(format(...args));
    // One line is at most 2 KB, so a huge error dump can't fill the file
    const text = `[${level}] ${raw.length > MAX_LINE ? raw.slice(0, MAX_LINE) + '…' : raw}`;
    const now = Date.now();
    if (text === last.text && now - last.at < REPEAT_MS) {
      last.repeats++;
      last.at = now;
      return;
    }
    flushRepeats();
    last = { text, at: now, repeats: 0 };
    append(`${new Date(now).toISOString()} ${text}\n`);
  } catch {
    /* logging must never break the app */
  }
}

export const log = {
  info: (...a: unknown[]) => write('info', a),
  warn: (...a: unknown[]) => write('aviso', a),
  error: (...a: unknown[]) => write('erro', a)
};

/** Sends console output and crashes of the main process to the log file too. */
export function startLogging(): void {
  try {
    mkdirSync(logDir(), { recursive: true });
    // Only the two log files live here (older versions could leave others behind)
    for (const name of readdirSync(logDir())) if (name !== 'game-hub.log' && name !== 'game-hub.old.log') rmSync(path.join(logDir(), name), { recursive: true, force: true });
    size = fileSize(logFile());
    ready = true;
  } catch {
    return;
  }
  for (const [name, level] of [['log', 'info'], ['warn', 'aviso'], ['error', 'erro']] as const) {
    const orig = console[name].bind(console);
    console[name] = (...a: unknown[]) => {
      orig(...a);
      write(level, a);
    };
  }
  process.on('uncaughtException', (e) => write('erro', ['Erro não tratado:', e]));
  app.on('will-quit', () => {
    try {
      flushRepeats();
    } catch {
      /* ignore */
    }
  });
  process.on('unhandledRejection', (e) => write('erro', ['Promessa rejeitada:', e]));
  write('info', [`Game Hub ${app.getVersion()} a arrancar (Electron ${process.versions.electron}, ${process.platform} ${process.arch})`]);
}
