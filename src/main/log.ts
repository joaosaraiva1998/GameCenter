import { app } from 'electron';
import path from 'node:path';
import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { format } from 'node:util';

/**
 * The app's log file, for finding errors: <userData>\logs\game-hub.log (about 2 MB, plus
 * the previous one as game-hub.old.log). Secrets never get in: tokens, codes and keys are
 * masked before anything is written.
 */
const MAX_BYTES = 2 * 1024 * 1024;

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

function write(level: string, args: unknown[]): void {
  if (!ready) return;
  try {
    const f = logFile();
    try {
      if (statSync(f).size > MAX_BYTES) renameSync(f, path.join(logDir(), 'game-hub.old.log'));
    } catch {
      /* no file yet */
    }
    const line = `${new Date().toISOString()} [${level}] ${redact(format(...args))}\n`;
    appendFileSync(f, line, 'utf8');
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
  process.on('unhandledRejection', (e) => write('erro', ['Promessa rejeitada:', e]));
  write('info', [`Game Hub ${app.getVersion()} a arrancar (Electron ${process.versions.electron}, ${process.platform} ${process.arch})`]);
}
