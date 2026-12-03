# Game Center

App de desktop para Windows que junta num só sítio os jogos de todas as tuas plataformas: os que tens instalados e os que tens mas ainda não instalaste. Cada jogo tem um botão **Jogar** ou **Instalar** que abre o launcher certo.

## Plataformas

| Plataforma | Instalados | Por instalar | Como é detetado |
|---|---|---|---|
| Steam | ✅ | ✅ (com API key) | `libraryfolders.vdf` + `appmanifest_*.acf`; biblioteca via Steam Web API |
| Epic Games | ✅ | ✅ | Manifestos em `ProgramData\Epic\...\Manifests`; biblioteca via cache do launcher (`catcache.bin`) |
| GOG | ✅ | ✅ (com GOG Galaxy) | Registo `GOG.com\Games`; biblioteca via `galaxy-2.0.db` |
| Xbox / Microsoft Store | ✅ | — | `Get-AppxPackage` + `MicrosoftGame.config` |
| EA app | ✅ | — | Registo (desinstalar) + `__Installer\installerdata.xml` |
| Ubisoft Connect | ✅ | — | Registo `Ubisoft\Launcher\Installs` |
| Battle.net | ✅ | — | Registo (desinstalar) |
| Manual | ✅ | — | Qualquer `.exe` que adiciones nas Definições |

Nada sai do teu PC, exceto o pedido à Steam Web API (se configurares a chave) e o download das capas.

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

Os dados da app (definições e cache) ficam em `%APPDATA%\game-center`.

## Estrutura

```
src/main/scanners/   um ficheiro por plataforma
src/main/library.ts  junta tudo, cache e definições
src/main/index.ts    janela, IPC, lançar jogos
src/renderer/        interface (React)
```
