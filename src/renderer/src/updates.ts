import { Game, PlatformId } from '../../shared/types';
import { t } from '../../shared/i18n';

/** Launchers that keep their games updated by themselves and don't tell other apps. */
const AUTO_UPDATING: Partial<Record<PlatformId, string>> = {
  ea: 'Automáticas na EA app',
  battlenet: 'Automáticas na Battle.net',
  ubisoft: 'Automáticas no Ubisoft Connect',
  xbox: 'Automáticas na Microsoft Store',
  other: 'Automáticas no launcher do jogo'
};

export const hasPendingUpdate = (g: Game) =>
  g.installed && (g.update?.status === 'available' || g.update?.status === 'downloading' || g.update?.status === 'paused');

export function updateLabel(g: Game): string {
  return t(updateLabelPt(g));
}

function updateLabelPt(g: Game): string {
  switch (g.update?.status) {
    case 'available':
      return 'Atualização disponível';
    case 'downloading':
      return 'A atualizar';
    case 'paused':
      return 'Atualização em pausa';
    case 'upToDate':
      return 'Atualizado';
    default:
      if (AUTO_UPDATING[g.platform]) return AUTO_UPDATING[g.platform]!;
      if (g.platform === 'epic') return 'Vê no launcher da Epic';
      return 'Sem informação do launcher';
  }
}
