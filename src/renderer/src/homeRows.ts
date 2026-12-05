import { PLATFORM_LABELS, PlatformId } from '../../shared/types';
import { t } from '../../shared/i18n';

/** One row of Início; the user can turn each one off in Definições › Início. */
export interface HomeRow {
  id: string;
  kind: 'favorites' | 'mostPlayed' | 'installed' | 'notInstalled';
  platform?: PlatformId;
}

const PLATFORMS = Object.keys(PLATFORM_LABELS) as PlatformId[];

/** Every Início row, in the order shown: the general ones, then installed / not installed per platform. */
export const ALL_HOME_ROWS: HomeRow[] = [
  { id: 'favorites', kind: 'favorites' },
  { id: 'mostPlayed', kind: 'mostPlayed' },
  { id: 'installed', kind: 'installed' },
  ...PLATFORMS.flatMap((p): HomeRow[] => [
    { id: `${p}:installed`, kind: 'installed', platform: p },
    { id: `${p}:notInstalled`, kind: 'notInstalled', platform: p }
  ])
];

/** The rows to show (rows with no games are left out later). */
export function homeRows(hidden: string[] = []): HomeRow[] {
  return ALL_HOME_ROWS.filter((r) => !hidden.includes(r.id));
}

export function homeRowTitle(r: HomeRow): string {
  if (!r.platform) return t(r.kind === 'favorites' ? 'Favoritos' : r.kind === 'mostPlayed' ? 'Mais Jogados' : 'Instalados');
  return t(r.kind === 'installed' ? '{platform} · Instalados' : '{platform} · Por Instalar', { platform: t(PLATFORM_LABELS[r.platform]) });
}
