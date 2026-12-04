# Game Hub — recapitulação (4 dez 2026, versão 0.1.0, commit 2448f12)

Resumo do que a app faz hoje, como protege os teus dados, o que foi testado neste PC e o que ainda falta.

## 1. Funcionalidades

| Área | O que faz |
|---|---|
| **Plataformas** | Steam, Epic, GOG, Xbox/Microsoft Store, EA app, Ubisoft Connect, Battle.net, Hytale ("Outros launchers") e jogos adicionados à mão. Deteta os jogos instalados no PC (registo, manifests, bases de dados dos launchers). |
| **Contas** | Steam (navegador + Web API key), Epic (navegador, colar código), GOG (janela da app; com Google continua no navegador e a app apanha o endereço copiado), Xbox (janela da app). EA/Ubisoft/Battle.net/Hytale ligam com a sessão do launcher deste PC, só depois de confirmares. Todas têm "Desligar" com confirmação. |
| **Início** | Destaque, cartões estilo loja (jogar/instalar, ☆, ⋯), jogados recentemente, aviso de atualizações. |
| **Biblioteca** | Pesquisa, filtros (plataforma, estado, géneros com contagens certas, tempo de jogo, tamanho), ordenar, 3 vistas, favoritos, ocultar, menu ⋯ / botão direito. |
| **Detalhes do jogo** | Capa/arte, géneros, versão instalada/mais recente, tamanho, pasta; Jogar, Atualizar, Abrir pasta, Abrir no launcher, Verificar ficheiros. |
| **Jogar** | Abre pelo launcher; se o link do launcher falhar (ex.: Epic avariada) abre o .exe do jogo. |
| **Atualizações** | Steam (incluindo "Atualizar agora" que põe em prioridade alta e reinicia a Steam), Epic (versões da conta), Battle.net (versão local vs serviço público da Blizzard); EA/Ubisoft/Hytale mostram "Automáticas no launcher". |
| **Capas e géneros** | Loja Steam; para jogos fora da Steam, Wikipédia. |
| **Janela** | Sem barra do Windows, botões brancos, texto nítido (sem GPU), área de notificação opcional, guarda tamanho/posição, uma só instância. |
| **Instalador** | `npm run dist:win` → `dist\Game-Hub-Setup-<versão>.exe` (NSIS, por utilizador, atalhos no ambiente de trabalho e menu Iniciar, desinstalador). Uma versão nova instala por cima e atualiza. A versão aparece nas Definições (canto inferior esquerdo). |

## 2. Segurança

**Contas e chaves**
- Tokens (Epic, GOG, Xbox) e a Steam Web API key ficam **só** em `%APPDATA%\Game Center\accounts.bin`, encriptado com o Windows (DPAPI, via Electron safeStorage). Se o Windows não puder encriptar, a app **não escreve** nada e guarda só em memória.
- `settings.json` não tem segredos (só "existe uma key"); a key nunca volta à janela da app; a caixa da key é do tipo password e vem vazia.
- O primeiro login é sempre teu: nada liga sozinho. EA/Ubisoft/Battle.net/Hytale só leem o **nome** da conta nos ficheiros dos launchers (email mascarado, `j***@gmail.com`); nunca tokens nem palavras-passe.
- As janelas de login usam sessões em memória (sem cookies no disco); as pastas antigas com cookies são apagadas no arranque. "Desligar" apaga o token do PC e, na Epic, termina a sessão no servidor.
- A app só fala com os servidores oficiais (Epic, GOG, Microsoft/Xbox, Steam, Blizzard para versões, Wikipédia para capas). Não há servidor próprio nem telemetria.
- A leitura da área de transferência (GOG) só devolve o endereço exato de sucesso do GOG; qualquer outro texto fica privado.

**App**
- `contextIsolation: true`, sem `nodeIntegration`, Content-Security-Policy no `index.html`; a janela só abre links `https:` no navegador.
- Ações de abrir só aceitam protocolos conhecidos (`steam:`, `com.epicgames.launcher:`, `goggalaxy:`, `uplay:`, `origin2:`, `battlenet:`, `https:`).
- As chaves `CLIENT_ID/CLIENT_SECRET` no código são as públicas dos clientes oficiais (as mesmas que o Heroic/Legendary usam), não são tuas.

**Pontos a melhorar (recomendações)**
1. Janela principal com `sandbox: false`: o preload só usa `contextBridge` e `ipcRenderer`, por isso pode passar a `sandbox: true`.
2. Instalador sem assinatura digital: o Windows SmartScreen avisa "editor desconhecido" ao instalar. Resolve-se com um certificado de assinatura de código.
3. Ao desinstalar, os dados ficam (de propósito), incluindo `accounts.bin` encriptado. Sugestão: perguntar no desinstalador "Apagar também as contas e definições?".
4. Existe uma pasta antiga `%APPDATA%\Game Hub` (de 3 dez, 13:22) com um `accounts.bin` antigo que a app já não usa. Pode ser apagada (decisão tua).
5. Atualizações da app: hoje és tu que corres o instalador novo; não há atualização automática.

## 3. Testes

- `npm test`: 13 ficheiros, **105/105** (lógica + interface em jsdom). Corre no GitHub em cada push (só as partes alteradas).
- `npm run test:pc` (neste PC): abre uma **cópia isolada** da app (pasta temporária, ações gravadas em vez de executadas, nunca abre jogos nem a Steam, nunca guarda códigos/keys no relatório). Secções `base` e `contas`; `GH_TEST_ONLY` para correr só o que mudou.
- Testado hoje neste PC:
  - **Definições guardadas após reiniciar** (cópia isolada): favoritos, ocultos, área de notificação, plataformas ligadas, Steam key (encriptada), vista e filtros, barra lateral — **8/8**.
  - **Instalador 0.1.0**: instalação por utilizador em `%LOCALAPPDATA%\Programs\Game Hub`, atalhos no ambiente de trabalho e no menu Iniciar, entrada em "Aplicações", abre com os teus dados (contas Epic/GOG/Xbox ligadas, launchers ligados, Steam key), Definições mostram **Game Hub v0.1.0** no canto inferior esquerdo.
  - **Atualização 0.1.0 → 0.1.1** (versão só num build local, não guardada): instala por cima na mesma pasta, uma só entrada "Game Hub 0.1.1", dados e contas intactos, Definições mostram **v0.1.1**.
  - **Desinstalação**: app, pasta, atalhos e entrada removidos; `%APPDATA%\Game Center` (contas, definições, biblioteca) mantido.

## 4. O que falta / limitações conhecidas

- Xbox: a conta só diz o que jogaste (inclui Game Pass); por isso só mostra os instalados, com opção para os jogados.
- EA, Ubisoft, Battle.net, Hytale: não há biblioteca online (só jogos instalados).
- Login com Google no GOG só funciona no navegador.
- Capas de jogos fora da Steam vêm da Wikipédia (o Hytale tem só o logótipo).
- Por testar à mão: logins reais em todas as plataformas, abrir/instalar jogos em cada launcher, "Atualizar agora" com a Steam real até ao download.

## 5. Lembrete

Desinstalar o **Skate** (EA app) e o **Diablo III** (Battle.net), instalados só para testar.
