# Game Hub

O Game Hub junta numa só biblioteca os jogos de todas as tuas plataformas (Steam, Epic Games, GOG, Xbox, EA app, Ubisoft Connect, Battle.net, Hytale e jogos que adiciones à mão). Mostra os que tens instalados e os que tens mas ainda não instalaste, e cada jogo tem um botão para **Jogar** ou **Instalar** que abre o launcher certo.

A app só **lê** as tuas bibliotecas. Não guarda nada na rede, não compra nada e não altera as tuas contas.

## Instalar

1. Corre `Game-Hub-Setup-0.1.0.exe`.
2. Se o Windows mostrar "O Windows protegeu o computador" (SmartScreen), carrega em **Mais informações** e depois em **Executar mesmo assim**. Aparece porque o instalador não está assinado.
3. Escolhe a pasta de instalação (não precisa de administrador) e termina. Ficam atalhos "Game Hub" no ambiente de trabalho e no menu Iniciar.

## Atualizar para uma versão nova

Corre o instalador novo por cima. Ele deteta a versão instalada e substitui-a no mesmo sítio. As definições, as contas ligadas e a biblioteca mantêm-se. Se a app estiver aberta, o instalador pede para a fechar.

A versão instalada aparece em **Definições**, no canto inferior esquerdo.

## Desinstalar

Definições do Windows > Aplicações > **Game Hub** > Desinstalar. Os teus dados (definições, contas e cache) ficam guardados em `%APPDATA%\Game Center`. Para apagar tudo, apaga essa pasta depois de desinstalar.

## Como funciona

### Barra lateral

- **Início**: destaques e filas de favoritos, mais jogados, instalados e por instalar.
- **Biblioteca**: todos os jogos em grelha (cartões grandes ou pequenos) ou lista, com pesquisa, ordenação e filtros (plataforma, estado, género, tempo de jogo, tamanho no disco).
- **Instalados**, **Por instalar**, **Favoritos** e **Mais jogados**: atalhos para essas listas.
- **Atualizações**: jogos com atualização disponível. Os que o launcher atualiza sozinho aparecem com essa indicação.
- **Atualizar biblioteca**: volta a procurar jogos em todas as plataformas.

### Cada jogo

Clica num jogo para ver capa, descrição, géneros e tempo de jogo. O botão **⋯** dá acesso a favoritos, ocultar, abrir a pasta do jogo, abrir no launcher e verificar ficheiros (quando a plataforma o permite).

### Contas

No menu **Contas** ligas cada plataforma:

- **Steam**: a tua Steam Web API key e "Entrar com Steam".
- **Epic Games, GOG e Xbox**: login na página oficial de cada uma, numa janela da app. Quem escreve a palavra-passe és sempre tu.
- **EA app, Ubisoft Connect, Battle.net e Hytale**: a app mostra a conta com sessão iniciada no launcher e só liga depois de carregares em **Ligar esta conta**.

Na Xbox aparecem só os jogos instalados, porque a Microsoft só indica os jogos que jogaste e não os que compraste. Se quiseres ver também esses (Game Pass, gratuitos, demos), ativa "Mostrar também os jogos que só jogaste".

**Desligar** remove a ligação e todos os dados dessa plataforma guardados pela app.

### Definições

- Ligar ou desligar plataformas.
- Adicionar jogos à mão: escolhes o `.exe` e, se quiseres, uma foto do PC para capa.
- **Registos de erros**: o local do ficheiro de erros e um botão para abrir a pasta.

## Privacidade e segurança

- Os tokens de acesso ficam no teu PC, encriptados pelo Windows (DPAPI), e só a tua conta do Windows os consegue ler.
- A app só faz pedidos de leitura às plataformas (biblioteca, capas, informação dos jogos). A única escrita fora da app é o "Atualizar agora" da Steam, que altera os ficheiros locais da Steam para ela atualizar o jogo.
- O ficheiro de erros (`%APPDATA%\Game Center\logs\game-hub.log`) esconde tokens, chaves e emails antes de os escrever.

## Onde ficam os dados

| O quê | Onde |
|---|---|
| Programa | A pasta que escolheste na instalação |
| Definições, biblioteca, capas, contas | `%APPDATA%\Game Center` |
| Registo de erros | `%APPDATA%\Game Center\logs\game-hub.log` |
