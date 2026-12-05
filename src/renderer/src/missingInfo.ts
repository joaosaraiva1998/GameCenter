import { Game, PlatformId } from '../../shared/types';
import { t } from '../../shared/i18n';

const NAME: Record<PlatformId, string> = {
  steam: 'a Steam',
  epic: 'a Epic Games',
  gog: 'o GOG',
  xbox: 'a Microsoft Store',
  ea: 'a EA app',
  ubisoft: 'o Ubisoft Connect',
  battlenet: 'a Battle.net',
  other: 'o launcher deste jogo',
  manual: ''
};

/**
 * Why the details card shows less about this game than about others: each line
 * names the information that is missing and where it would have to come from.
 */
export function missingInfo(g: Game): string[] {
  const out: string[] = [];
  const who = t(NAME[g.platform]);
  if (g.platform === 'manual') {
    out.push(t('Nos jogos adicionados à mão a app não sabe o tempo de jogo, a versão nem as atualizações.'));
  } else {
    if (g.playtimeMinutes === undefined)
      out.push(
        g.platform === 'steam'
          ? t('Tempo de jogo: a Steam só o dá com a Web API key válida em Contas e com os detalhes de jogo do perfil públicos.')
          : g.platform === 'epic'
            ? t('Tempo de jogo: a Epic só o dá com a conta Epic ligada em Contas, e só para jogos que abriste pelo launcher.')
            : t('Tempo de jogo: {who} não o partilha com outras apps.', { who })
      );
    if (g.installed) {
      if (g.sizeBytes === undefined)
        out.push(
          g.platform === 'xbox'
            ? t('Tamanho no disco: o Windows não deixa ler a pasta dos jogos da Microsoft Store.')
            : t('Tamanho no disco: {who} não o indica e ainda estou a medir a pasta (ou não a consigo ler).', { who })
        );
      if (!g.update?.installedVersion) out.push(t('Versão instalada: {who} não a indica.', { who }));
      if (!g.update?.lastUpdated) out.push(t('Última atualização: só a Steam indica a data.'));
    }
  }
  if (!g.installed) out.push(t('Tamanho, versão e pasta só aparecem depois de instalar o jogo.'));
  if (!g.genres?.length) out.push(t('Géneros: não encontrei este jogo na loja Steam, de onde vêm os géneros.'));
  return out;
}
