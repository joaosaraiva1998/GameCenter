import { Game } from '../../shared/types';

export const hasPendingUpdate = (g: Game) =>
  g.installed && (g.update?.status === 'available' || g.update?.status === 'downloading' || g.update?.status === 'paused');

export function updateLabel(g: Game): string {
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
      return 'Estado desconhecido';
  }
}
