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

/** Every row in the user's order (rows missing from the saved order keep their default place at the end). */
export function orderedHomeRows(order: string[] = []): HomeRow[] {
  const pos = (r: HomeRow) => {
    const i = order.indexOf(r.id);
    return i === -1 ? order.length + ALL_HOME_ROWS.indexOf(r) : i;
  };
  return [...ALL_HOME_ROWS].sort((a, b) => pos(a) - pos(b));
}

/** The rows to show, in order (rows with no games are left out later). */
export function homeRows(hidden: string[] = [], order: string[] = []): HomeRow[] {
  return orderedHomeRows(order).filter((r) => !hidden.includes(r.id));
}

/** Moves a row one place up (-1) or down (+1); returns the full new order. */
export function moveHomeRow(order: string[] | undefined, id: string, by: -1 | 1): string[] {
  const ids = orderedHomeRows(order).map((r) => r.id);
  const i = ids.indexOf(id);
  const j = i + by;
  if (i === -1 || j < 0 || j >= ids.length) return ids;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return ids;
}

export function homeRowTitle(r: HomeRow): string {
  if (!r.platform) return t(r.kind === 'favorites' ? 'Favoritos' : r.kind === 'mostPlayed' ? 'Mais Jogados' : 'Instalados');
  return t(r.kind === 'installed' ? '{platform} · Instalados' : '{platform} · Por Instalar', { platform: t(PLATFORM_LABELS[r.platform]) });
}
