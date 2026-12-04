# Testes do Game Hub

Os testes automáticos correm com `npm test` e no GitHub Actions (workflow **Testes**).
Regra: um teste que já passou não se repete, a não ser que essa parte mude.
No GitHub, cada push só corre os testes ligados aos ficheiros alterados
(`vitest --changed`); um "Run workflow" manual corre tudo. No PC, o `npm run test:pc`
só se corre quando a interface muda, e só para o que mudou. Cada funcionalidade
nova traz o seu teste em `test/` (lógica), `test/ui/` (interface) ou `test/pc/`.

## O que já está testado automaticamente

| Área | O que é verificado | Ficheiro |
|---|---|---|
| Steam: leitura | bibliotecas, appmanifest, estados de update, SteamID, última vez jogado | `test/parsers.test.ts`, `test/updates.test.ts` |
| Steam: atualizar já | fecha a Steam, põe os updates pendentes em prioridade alta, só mexe no jogo escolhido, não reinicia se não houver nada | `test/steamAutoUpdate.test.ts`, `test/parsers.test.ts` |
| Epic | manifests, cache do catálogo, esconder Bonus Content/bandas sonoras, exe do jogo quando o launcher está avariado | `test/parsers.test.ts` |
| GOG | base de dados do Galaxy e registo | `test/gogdb.test.ts`, `test/parsers.test.ts` |
| EA, Ubisoft, Battle.net, Xbox | leitura do registo e do MicrosoftGame.config | `test/parsers.test.ts` |
| Contas | juntar a biblioteca online com a local, versões da Epic | `test/accounts.test.ts` |
| Géneros e capas | limpeza dos nomes para pesquisa, escolha do resultado certo, quando voltar a procurar | `test/metadata.test.ts` |
| Filtros | estado, plataforma, géneros, tempo de jogo, tamanho, ordenação, contagens | `test/filters.test.ts` |
| Início | destaque, cartões, estrela de favoritos no cartão, "Instalar" no cartão abre a instalação, abrir detalhes, jogados recentemente, logótipo encolhe/expande a barra | `test/ui/app.test.tsx` |
| Biblioteca | menu de plataforma com contagens, contagens dos géneros seguem os outros filtros, painel de filtros (Aplicar/Limpar), ordenar, vistas, pesquisa, ocultar jogo, menu ⋯ | `test/ui/app.test.tsx` |
| Jogar | abrir um jogo e guardar a hora, usar o exe do jogo quando o link do launcher falha | `test/ui/app.test.tsx` |
| Atualizações | "Atualizar tudo agora", atualizar só um jogo da Steam, cancelar a confirmação, outras plataformas | `test/ui/app.test.tsx` |
| Contas e Definições | ligar conta Epic, adicionar jogo manual e guardar | `test/ui/app.test.tsx` |

## O que ainda falta testar (só dá para testar no PC)

Estas partes dependem dos programas e contas reais no teu PC, por isso não entram nos testes automáticos:

- **Scans reais** de cada plataforma: confirmar que aparecem todos os jogos da Steam, Epic, GOG, Xbox, EA, Ubisoft e Battle.net.
- **Logins reais**: Epic, GOG e "Entrar com Steam" no navegador.
- **Abrir e instalar jogos** em cada launcher (Epic precisa de ser reparada primeiro).
- **"Atualizar agora" com a Steam real**: confirmar que o download começa depois de a Steam reabrir.
- **Capas e géneros vindos da internet** (lojas Steam, Epic e GOG).
- **Janela**: botões minimizar/maximizar/fechar, arrastar a janela pela barra de cima, nitidez do texto.
- **Instalador** (`npm run dist:win`): instalar, abrir e desinstalar o Game Hub.
- **Diálogos ainda sem teste de interface**: remover jogo manual, desligar conta, chave da Steam API.
