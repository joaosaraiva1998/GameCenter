# Instalador do Game Hub

## Criar o instalador (no PC com Windows)

```
npm install
npm run dist:win
```

O instalador fica em `dist\Game-Hub-Setup-<versão>.exe`.

## O que o instalador faz

- Deixa escolher a pasta de instalação (por omissão, só para o utilizador atual, sem pedir administrador).
- Cria atalhos no ambiente de trabalho e no menu Iniciar ("Game Hub") e abre a app no fim.
- Regista o desinstalador em Definições do Windows > Aplicações ("Game Hub").

## Novas versões

1. Sobe a versão em `package.json` (ex.: `0.1.0` → `0.2.0`).
2. `npm run dist:win`.
3. Corre o novo instalador: deteta a versão instalada (mesmo `appId`), remove-a e instala a nova no mesmo sítio.

As definições, as contas ligadas (encriptadas) e a cache ficam na pasta de dados do utilizador
(`%APPDATA%\Game Center` ou `%APPDATA%\Game Hub`) e **não** são apagadas ao atualizar nem ao desinstalar.
Para apagar tudo, depois de desinstalar apaga essa pasta à mão.

Se a app estiver aberta (ou na área de notificação), o instalador pede para a fechar.
A versão instalada aparece em Definições, no canto inferior esquerdo.
