# Game Hub 1.0.7

O Game Hub junta numa só biblioteca os jogos de todas as plataformas que tens no PC: **Steam, Epic Games, GOG, Xbox / Microsoft Store, EA app, Ubisoft Connect, Battle.net, Hytale** e jogos que adicionas à mão. Mostra os que tens instalados e, nas contas ligadas, os que tens mas ainda não instalaste. Cada jogo tem **Jogar** ou **Instalar**, que abre o launcher certo.

A app **só vê** as tuas bibliotecas: não compra, não instala nem desinstala nada por si, e não guarda nada na rede.

Requisitos: Windows 10/11 de 64 bits.

---

## Instalar

1. Corre **Game-Hub-Setup-1.0.7.exe** e escolhe a língua (**Português** ou **English**). A app abre nessa língua; podes mudá-la depois em **Definições › Idioma**.
2. Se aparecer "O Windows protegeu o seu PC" (SmartScreen), carrega em **Mais informações** → **Executar mesmo assim**. Aparece porque o instalador ainda não tem assinatura digital.
3. Escolhe a pasta (por omissão `%LOCALAPPDATA%\Programs\Game Hub`; só para o teu utilizador, não precisa de administrador) e carrega em **Instalar**. No fim o Game Hub abre sozinho.
4. Ficam atalhos **Game Hub** no ambiente de trabalho e no menu Iniciar.

Verificação do ficheiro (opcional), SHA-256 de `Game-Hub-Setup-1.0.7.exe`:
`7CFC6070C6F955B7E80D07AFDEA7863497D576DACFD6D893AEEB80AEE167C11F` (PowerShell: `Get-FileHash .\Game-Hub-Setup-1.0.7.exe`).

## Atualizar para uma versão nova

Corre o instalador da versão nova (`Game-Hub-Setup-<versão>.exe`) por cima. Substitui a versão instalada no mesmo sítio e mantém contas, definições e biblioteca. Se a app estiver aberta, fecha-a primeiro. A versão instalada aparece em **Definições**, no canto inferior esquerdo.

## Desinstalar

**Definições do Windows › Aplicações › Game Hub › Desinstalar.** Remove a app e os atalhos. Os teus dados ficam em `%APPDATA%\Game Hub` (ou `%APPDATA%\Game Center` em PCs que já tinham a versão antiga) para uma reinstalação os encontrar. Para apagar tudo: na app, **Desligar** cada conta; depois de desinstalar, apaga essa pasta.

---

## Como funciona

### Barra lateral
- **Início** — um jogo em destaque e filas de jogos: **Favoritos**, **Mais jogados**, **Instalados** e, por plataforma, **Instalados** e **Por instalar** (ex.: "Steam · Por instalar"); aviso quando há atualizações. Em **Definições › Início** escolhes que filas aparecem e a ordem delas (↑ ↓).
- **Biblioteca** — todos os jogos.
- **Atualizações** — estado de atualização dos jogos instalados.
- **Jogados recentemente** — clique abre os detalhes, duplo clique joga.
- **Atualizar** (volta a procurar jogos), **Contas**, **Definições**.
- O logótipo encolhe/expande a barra.

### Cartões e jogos
- Cada cartão: **▶ Jogar** (ou **Instalar**), **☆** favorito e **⋯** (ver detalhes, favoritos, abrir pasta do jogo, abrir no launcher, ocultar). Botão direito também abre o menu.
- **Detalhes**: capa, géneros, plataforma, estado, versão instalada e mais recente, tamanho, tempo de jogo, pasta; botões Jogar/Instalar, Atualizar, Abrir pasta, Abrir no launcher, Verificar ficheiros (quando a plataforma deixa) e Ocultar.
- **Jogar** abre o jogo pelo launcher; se o link do launcher falhar (ex.: launcher da Epic avariado), abre diretamente o `.exe` do jogo.

### Biblioteca
- **Pesquisa** pelo nome.
- Filtros: **Plataforma**, **Estado** (todos, instalados, por instalar, favoritos, com atualização, ocultos) e **Géneros** (as contagens seguem os outros filtros); no painel ⛃ também **tempo de jogo** e **tamanho no disco**.
- **Ordenar**: nome A–Z/Z–A, instalados primeiro, tempo de jogo, tamanho, plataforma.
- Vistas: **mosaicos**, **mosaicos pequenos** e **lista**. Filtros, vista e barra lateral ficam guardados.

### Atualizações
- **Steam**: mostra atualizações disponíveis ou em pausa e o tamanho. "Atualizar agora" (por jogo) e "Atualizar tudo agora" põem o jogo em prioridade alta; a Steam fecha e volta a abrir e começa a transferir.
- **Epic**: compara a versão instalada com a mais recente da tua conta (precisa da conta Epic ligada). O tempo de jogo da Epic também vem da conta Epic ligada.
- **Battle.net**: compara a versão instalada com o serviço público da Blizzard.
- **EA app, Ubisoft Connect, Xbox, Hytale**: "Automáticas no launcher" — esses launchers atualizam sozinhos.

### Contas
Em **Contas** há duas formas de ligar cada plataforma. **O primeiro login é sempre feito por ti**, e cada conta tem **Desligar** (com confirmação).

**Biblioteca Completa (recomendado)**: entras com a conta da plataforma e vês a biblioteca toda, isto é, os jogos instalados, os que tens por instalar e o tempo de jogo.

| Plataforma | Como ligar |
|---|---|
| **Steam** | **Ligar com Web API key.** Crias uma key grátis em steamcommunity.com/dev/apikey (domínio `localhost`) e colas-a; o SteamID é lido da Steam instalada neste PC, sem login. Só se a app não encontrar a conta da Steam no PC é que pede para **entrar no navegador** (login oficial da Steam) para saber o SteamID. Os detalhes de jogo do teu perfil têm de estar públicos. |
| **Epic Games** | **Entrar no navegador**; no fim a página mostra um texto com `authorizationCode`: copia-o e cola na app. |
| **GOG** | **Entrar** abre a página oficial do GOG numa janela da app (escreves tu os teus dados), ou **ou no navegador**: no fim a página fica em branco, carrega **Ctrl+L** e **Ctrl+C** e a app apanha o endereço sozinha. |
| **Xbox / Microsoft Store** | **Entrar** abre a página da Microsoft numa janela da app, ou **ou no navegador** (copias o endereço final e colas na app). |
| **EA app, Ubisoft Connect, Battle.net** | **Entrar** abre a página oficial numa janela da app; escreves tu os teus dados. Estas plataformas não têm uma forma oficial de outras apps lerem a biblioteca: a app usa a mesma ligação que apps como o Playnite, que pode deixar de funcionar se elas a mudarem. |

**Ligadas pelo PC (alternativa)**: forma secundária, para quando não entras com a conta. **Ligar** usa a sessão com que entraste no launcher deste PC (Epic Games Launcher, GOG Galaxy, EA app, Ubisoft Connect, Battle.net, outros launchers como o Hytale). Mostra só o nome (ex.: `j***@gmail.com`) e só liga depois de **Ligar esta conta**. Se não houver sessão, há **Abrir o launcher** e **Verificar outra vez**. **Falta informação por esta via**: em geral só aparecem os jogos instalados, sem os que tens por instalar nem o tempo de jogo (no GOG Galaxy, os que ele já sincronizou). Cada plataforma tem uma nota a explicar, também na hora de ligar.

**Desligar** apaga do PC tudo sobre essa plataforma: o acesso, os favoritos e ocultos dela, a cache de capas/géneros e os seus jogos na biblioteca (na Steam também a key e o SteamID; na Epic termina também a sessão no servidor da Epic).

### Definições
Três separadores:
- **Idioma**: Português ou English; **ficar na área de notificação** (junto ao relógio) ao minimizar ou fechar (o ícone tem **Abrir**, **Minimizar** e **Sair**; "Sair" fecha a app de vez); **Registos de Erros** com o local do ficheiro e **Abrir pasta**.
- **Início**: que filas aparecem no Início e por que ordem (↑ ↓).
- **Plataformas**: liga ou desliga cada uma na biblioteca, e **Adicionar Jogo à Mão**: nome, o `.exe` (escolhido sempre com **Escolher…**) e capa (endereço de imagem ou **Escolher foto…** do PC; a app guarda uma cópia).

A versão da app aparece no canto inferior esquerdo.

### Capas e géneros
Vêm da loja Steam; para jogos que não estão na Steam, da Wikipédia. Nos jogos adicionados à mão podes usar a tua própria foto.

---

## Limitações

- **EA app, Ubisoft Connect e Battle.net** não têm uma forma oficial de outras apps lerem a biblioteca. Com **Entrar** a app usa a mesma ligação que o Playnite; se elas a mudarem, pode deixar de funcionar até a app ser atualizada. Pelo launcher só aparecem os jogos **instalados**.
- **Hytale** e outros launchers: só aparecem os jogos **instalados**.
- Jogos da Ubisoft comprados na Epic ou na Steam aparecem nessas plataformas.
- **Xbox**: a Microsoft só indica os jogos que **jogaste** (inclui Game Pass, gratuitos e demos), não os que compraste. Por isso aparecem só os instalados; em Contas há a opção "Mostrar também os jogos que só jogaste". Jogos da Xbox com o mesmo nome de um que já tens noutra plataforma não aparecem repetidos.
- **Steam**: os jogos por instalar e o tempo de jogo precisam da Web API key e do perfil com os detalhes de jogo públicos. A Steam pode pôr em pausa os updates de jogos que não abres há muito tempo; "Atualizar agora" resolve isso reiniciando a Steam.
- **Epic**: o login é por código copiado (a Epic não deixa outras apps receber o login automaticamente). Depois de uma reparação do launcher, a app usa a lista de instalações da Epic para continuar a encontrar os jogos.
- **GOG com Google**: o Google bloqueia logins em janelas de apps, por isso esse caso continua no navegador.
- **Atualizações**: só a Steam, a Epic (com conta) e a Battle.net dizem se há versão nova; os outros launchers atualizam sozinhos e a app não consegue saber.
- **Capas**: jogos fora da Steam usam a imagem da Wikipédia, quando existe (alguns, como o Hytale, só têm o logótipo).
- **Jogar/Instalar/Atualizar** abrem sempre o launcher oficial; a app não descarrega jogos por si.
- **Instalador sem assinatura digital**: o Windows mostra o aviso do SmartScreen na instalação.
- **Atualização da app** é manual: corre o instalador da versão nova.
- Só Windows.

---

## Privacidade e segurança

- **Contas e chaves** (acesso à Epic, GOG, Xbox, EA, Ubisoft e Battle.net e a Steam Web API key) ficam só em `accounts.bin`, na pasta de dados da app, **encriptadas pelo Windows** (DPAPI): só a tua conta do Windows as lê. Se o Windows não puder encriptar, a app não escreve nada no disco.
- `settings.json` não tem segredos; a key nunca volta a aparecer no ecrã.
- As janelas de login da Steam, Epic, GOG e Xbox não guardam cookies no disco (a da EA, Ubisoft e Battle.net precisa de guardar a sessão: ver acima).
- A app só fala com os servidores oficiais das plataformas (e com a loja Steam e a Wikipédia para capas). **Não tem servidor próprio nem telemetria.** Os pedidos às plataformas são de leitura; as únicas exceções são o próprio login e, na Epic, terminar a sessão ao desligar.
- A única escrita fora da app é o "Atualizar agora" da Steam, que altera os ficheiros locais da Steam para ela atualizar o jogo.
- Pelos launchers deste PC só lê o **nome** da conta, nunca palavras-passe nem tokens guardados por eles.
- Na EA, Ubisoft e Battle.net, a sessão da janela de login fica numa área própria da app (cookies encriptados pelo Windows); **Desligar** apaga-a.
- O ficheiro de registo **esconde** tokens, códigos, chaves e emails.
- A app só abre programas e pastas que encontrou nas plataformas ou que escolheste em **Escolher…**.
- A janela corre isolada (sandbox, contextIsolation, Content-Security-Policy) e só abre links `https` no navegador.

## Onde ficam os ficheiros

| O quê | Onde |
|---|---|
| Programa | A pasta escolhida na instalação (por omissão `%LOCALAPPDATA%\Programs\Game Hub`) |
| Contas (encriptadas), definições, biblioteca, capas | `%APPDATA%\Game Hub` (ou `%APPDATA%\Game Center` em PCs que já tinham a versão antiga) |
| Registo de erros | `logs\game-hub.log` dentro dessa pasta de dados (até 512 KB; o anterior em `game-hub.old.log`, cerca de 1 MB no total, gerido pela app); o caminho exato aparece em Definições › Idioma › Registos de Erros |

## Problemas comuns

- **"Entrar no navegador" parece não fazer nada** → o navegador abriu minimizado; vê a barra de tarefas.
- **O login do GOG com Google não avança na janela** → normal; usa o navegador ou o email e palavra-passe do GOG.
- **Um jogo Epic aparece como não instalado depois de reparar o launcher** → abre o launcher da Epic uma vez e carrega em **Atualizar**.
- **Os jogos da EA/Ubisoft/Battle.net não aparecem** → em Contas, **Entrar** nessa plataforma (ou, só para os instalados, **Ligar** em Ligadas pelo PC).
- **Faltam os jogos por instalar** → em Contas, entra com a conta da plataforma em **Biblioteca Completa**; a ligação pelo launcher só mostra os instalados.
- **Algo correu mal** → Definições › Idioma › Registos de Erros › **Abrir pasta**, e envia o `game-hub.log` (não tem segredos).
