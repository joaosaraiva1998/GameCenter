import { BrowserWindow, session } from 'electron';

/**
 * Opens the platform's own login page in a separate window and resolves with
 * whatever `capture` extracts once the browser reaches the redirect page.
 * Credentials are typed into the platform's page, never into this app.
 */
export function openLoginWindow(opts: {
  url: string;
  partition: string;
  title: string;
  /** Called on every navigation; return a value to finish. */
  capture: (url: string, win: BrowserWindow) => Promise<string | undefined> | string | undefined;
  /** Also calls `capture` every this many ms (for pages that finish without navigating) */
  poll?: number;
  /** false: a hidden window that reuses a saved web session (no typing) */
  show?: boolean;
  /** Gives up after this many ms */
  timeout?: number;
}): Promise<string> {
  return new Promise((resolve, reject) => {
    const win = new BrowserWindow({
      width: 520,
      height: 760,
      title: opts.title,
      show: opts.show !== false,
      autoHideMenuBar: true,
      webPreferences: { session: session.fromPartition(opts.partition), contextIsolation: true, sandbox: true }
    });
    // Some login pages refuse embedded browsers; present a plain Chrome user agent.
    win.webContents.setUserAgent(
      win.webContents.getUserAgent().replace(/ Electron\/\S+/, '').replace(/ game-?(center|hub)\/\S+/i, '')
    );
    let done = false;
    let lastLogged = '';
    const check = async (url: string) => {
      // Events can still arrive while the window is closing: ignore them once it's gone
      if (done || win.isDestroyed()) return;
      if (url !== lastLogged) console.log(`[login] ${opts.title} → ${url.split('?')[0]}`);
      lastLogged = url;
      try {
        const v = await opts.capture(url, win);
        if (v && !done) {
          done = true;
          resolve(v);
          if (!win.isDestroyed()) win.close();
        }
      } catch (e) {
        if (done || win.isDestroyed()) return; // the window closed while capture was running
        console.error(`[login] ${opts.title}:`, e);
        done = true;
        reject(e);
        win.close();
      }
    };
    // Catch the redirect before it is loaded: return pages such as https://localhost/...
    // don't exist, so they would otherwise end on a connection error page.
    const ses = win.webContents.session;
    ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, cb) => {
      if (details.resourceType === 'mainFrame' && details.webContentsId === win.webContents.id) void check(details.url);
      cb({});
    });
    const giveUp = opts.timeout ? setTimeout(() => !win.isDestroyed() && win.close(), opts.timeout) : undefined;
    const timer = opts.poll ? setInterval(() => !win.isDestroyed() && void check(win.webContents.getURL()), opts.poll) : undefined;
    win.on('closed', () => {
      if (timer) clearInterval(timer);
      if (giveUp) clearTimeout(giveUp);
      ses.webRequest.onBeforeRequest(null);
    });
    win.webContents.on('will-navigate', (_e, url) => void check(url));
    win.webContents.on('will-redirect', (_e, url) => void check(url));
    win.webContents.on('did-navigate', (_e, url) => void check(url));
    win.webContents.on('did-fail-load', (_e, _code, _desc, url, isMainFrame) => isMainFrame && void check(url));
    win.webContents.on('did-finish-load', () => void check(win.webContents.getURL()));
    win.webContents.setWindowOpenHandler(({ url }) => {
      win.loadURL(url);
      return { action: 'deny' };
    });
    win.on('closed', () => {
      if (!done) reject(new Error('Login cancelado'));
    });
    win.loadURL(opts.url);
  });
}
