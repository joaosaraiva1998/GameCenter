# Game Hub

App de desktop para Windows que junta num só sítio os jogos de todas as tuas plataformas: os que tens instalados e os que tens mas ainda não instalaste. Cada jogo tem um botão **Jogar** ou **Instalar** que abre o launcher certo.

## Plataformas

| Plataforma | Instalados | Por instalar | Como é detetado |
|---|---|---|---|
| Steam | ✅ | ✅ (Contas: Web API key) | `libraryfolders.vdf` + `appmanifest_*.acf`; biblioteca via Steam Web API |
| Epic Games | ✅ | ✅ (Contas: login Epic, ou cache do launcher) | Manifestos em `ProgramData\Epic\...\Manifests`; biblioteca via cache do launcher (`catcache.bin`) |
| GOG | ✅ | ✅ (Contas: login GOG, ou GOG Galaxy) | Registo `GOG.com\Games`; biblioteca via `galaxy-2.0.db` |
| Xbox / Microsoft Store | ✅ | — | `Get-AppxPackage` + `MicrosoftGame.config` |
| EA app | ✅ | — | Registo (desinstalar) + `__Installer\installerdata.xml` |
| Ubisoft Connect | ✅ | — | Registo `Ubisoft\Launcher\Installs` |
| Battle.net | ✅ | — | Registo (desinstalar) |
| Manual | ✅ | — | Qualquer `.exe` que adiciones nas Definições |

### Contas

No menu **Contas** ligas a Steam com a Web API key (forma recomendada: o SteamID vem da Steam instalada no PC; o login no navegador só é pedido se não houver conta Steam no PC), a Epic e o GOG. O login é feito na página oficial de cada plataforma, numa janela à parte; a app só guarda o token de acesso, encriptado com o DPAPI do Windows (`%APPDATA%\Game Hub\accounts.bin`). A Epic e o GOG usam as mesmas APIs que launchers open-source como o Legendary e o Heroic.

EA, Ubisoft, Battle.net e Xbox ainda não têm forma de ler a biblioteca completa, por isso aparecem só os instalados.

## Funcionalidades

- Grelha com capas, filtros por plataforma e estado (todos, instalados, por instalar, favoritos), pesquisa e ordenação.
- Favoritos, ocultar jogos, abrir pasta de instalação.
- Cache local: a biblioteca aparece logo ao abrir e é atualizada em segundo plano.
- Definições: ligar/desligar plataformas, Steam Web API key, adicionar jogos à mão.

## Desenvolvimento

Precisas do [Node.js](https://nodejs.org) 22 ou mais recente.

```powershell
npm install
# se o npm 11+ não descarregar o Electron (erro "Electron failed to install correctly"):
node node_modules\electron\install.js
npm run dev        # abre a app em modo de desenvolvimento
npm test           # testes dos leitores de cada plataforma
npm run dist:win   # cria o instalador e a versão portátil em dist/
```

Os dados da app (definições, cache e contas) ficam em `%APPDATA%\Game Hub`, ou em `%APPDATA%\Game Center` se já usavas a app com o nome antigo.

## Estrutura

```
src/main/scanners/   um ficheiro por plataforma
src/main/library.ts  junta tudo, cache e definições
src/main/index.ts    janela, IPC, lançar jogos
src/renderer/        interface (React)
```
