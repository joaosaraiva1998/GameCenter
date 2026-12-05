import { app } from 'electron';
import type { Lang } from '../shared/i18n';
import { readRegTree } from './util/registry';

/** Windows language ids the installer can pick (pt_PT 2070, en_US 1033). */
export function langFromInstallerId(id: string | undefined): Lang | undefined {
  if (id === '2070' || id === '1046') return 'pt';
  if (id === '1033' || id === '2057') return 'en';
  return undefined;
}

/** Language for the first run: the one picked in the installer, else `fallback`, else the Windows language. */
export async function detectLanguage(fallback?: Lang): Promise<Lang> {
  if (process.platform === 'win32') {
    const keys = await readRegTree('HKCU\\Software\\Game Hub').catch(() => []);
    const fromInstaller = langFromInstallerId(keys[0]?.values['language']);
    if (fromInstaller) return fromInstaller;
  }
  if (fallback) return fallback;
  const locale = typeof app?.getLocale === 'function' ? app.getLocale() : 'pt';
  return locale.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}
