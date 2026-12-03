import { shell } from 'electron';
import http from 'node:http';
import { AddressInfo } from 'node:net';

const TIMEOUT_MS = 5 * 60_000;

const PAGE = (msg: string) =>
  `<!doctype html><meta charset="utf-8"><title>Game Center</title>` +
  `<body style="font-family:Segoe UI,sans-serif;background:#0f1117;color:#e8eaf1;display:grid;place-items:center;height:100vh;margin:0">` +
  `<div style="text-align:center"><h2>${msg}</h2><p>Podes fechar esta janela e voltar ao Game Center.</p></div>`;

/** Reads the SteamID64 from an OpenID return URL. */
export function steamIdFromReturn(url: URL): string | undefined {
  const claimed = url.searchParams.get('openid.claimed_id') ?? '';
  return claimed.match(/\/openid\/id\/(\d{17})$/)?.[1];
}

/**
 * Signs in through Steam's OpenID page in the user's default browser
 * (Steam blocks embedded browsers) and returns the SteamID64.
 * A one-off local server on 127.0.0.1 receives the return.
 */
export function loginSteam(): Promise<string> {
  return new Promise((resolve, reject) => {
    let timer: NodeJS.Timeout;
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname !== '/steam') {
        res.writeHead(404).end();
        return;
      }
      const id = steamIdFromReturn(url);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(PAGE(id ? 'Conta Steam ligada ✔' : 'Não foi possível ler a tua conta Steam'));
      finish(id ? undefined : new Error('A Steam não devolveu o teu SteamID'), id);
    });
    const finish = (err?: Error, id?: string) => {
      clearTimeout(timer);
      server.close();
      if (id) resolve(id);
      else reject(err ?? new Error('Login cancelado'));
    };
    server.on('error', (e) => finish(e));
    server.listen(0, '127.0.0.1', () => {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      const params = new URLSearchParams({
        'openid.ns': 'http://specs.openid.net/auth/2.0',
        'openid.mode': 'checkid_setup',
        'openid.return_to': `${base}/steam`,
        'openid.realm': `${base}/`,
        'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
        'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select'
      });
      timer = setTimeout(() => finish(new Error('O login na Steam demorou demasiado. Tenta outra vez.')), TIMEOUT_MS);
      shell.openExternal(`https://steamcommunity.com/openid/login?${params}`).catch((e) => finish(e));
    });
  });
}
