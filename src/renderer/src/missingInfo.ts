import { Game, PlatformId } from '../../shared/types';

const NAME: Record<PlatformId, string> = {
  steam: 'A Steam',
  epic: 'A Epic Games',
  gog: 'O GOG',
  xbox: 'A Microsoft Store',
  ea: 'A EA app',
  ubisoft: 'O Ubisoft Connect',
  battlenet: 'A Battle.net',
  other: 'O launcher deste jogo',
  manual: ''
};

/**
 * Why the details card shows less about this game than about others: each line
 * names the information that is missing and where it would have to come from.
 */
const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export function missingInfo(g: Game): string[] {
  const out: string[] = [];
  const who = NAME[g.platform];
  if (g.platform === 'manual') {
    out.push('Nos jogos adicionados à mão a app não sabe o tempo de jogo, a versão nem as atualizações.');
  } else {
    if (g.playtimeMinutes === undefined)
      out.push(
        g.platform === 'steam'
          ? 'Tempo de jogo: a Steam só o dá com a Web API key válida em Contas e com os detalhes de jogo do perfil públicos.'
          : g.platform === 'epic'
            ? 'Tempo de jogo: a Epic só o dá com a conta Epic ligada em Contas, e só para jogos que abriste pelo launcher.'
            : `Tempo de jogo: ${low(who)} não o partilha com outras apps.`
      );
    if (g.installed) {
      if (g.sizeBytes === undefined)
        out.push(
          g.platform === 'xbox'
            ? 'Tamanho no disco: o Windows não deixa ler a pasta dos jogos da Microsoft Store.'
            : `Tamanho no disco: ${low(who)} não o indica e ainda estou a medir a pasta (ou não a consigo ler).`
        );
      if (!g.update?.installedVersion) out.push(`Versão instalada: ${low(who)} não a indica.`);
      if (!g.update?.lastUpdated) out.push('Última atualização: só a Steam indica a data.');
    }
  }
  if (!g.installed) out.push('Tamanho, versão e pasta só aparecem depois de instalar o jogo.');
  if (!g.genres?.length) out.push('Géneros: não encontrei este jogo na loja Steam, de onde vêm os géneros.');
  return out;
}
