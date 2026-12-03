import { openLoginWindow } from './loginWindow';

const RETURN_TO = 'https://localhost/game-center/steam';

/** Signs in through Steam's own OpenID page and returns the SteamID64. */
export async function loginSteam(): Promise<string> {
  const params = new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'checkid_setup',
    'openid.return_to': RETURN_TO,
    'openid.realm': 'https://localhost/',
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select'
  });
  return openLoginWindow({
    url: `https://steamcommunity.com/openid/login?${params}`,
    partition: 'persist:steam-login',
    title: 'Entrar na Steam',
    capture: (url) => {
      if (!url.startsWith(RETURN_TO)) return undefined;
      const claimed = new URL(url).searchParams.get('openid.claimed_id') ?? '';
      const m = claimed.match(/\/openid\/id\/(\d{17})$/);
      if (!m) throw new Error('A Steam não devolveu o teu SteamID');
      return m[1];
    }
  });
}
