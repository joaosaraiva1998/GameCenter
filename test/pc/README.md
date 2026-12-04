# Teste da interface no PC (`npm run test:pc`)

Abre o Game Hub a sério neste PC (Windows), numa cópia separada, e percorre a app como um
utilizador: Início, cartões, barra lateral, pesquisa, filtros, géneros, ordenar, vistas,
detalhes, favoritos, ocultar, Jogar/Instalar/Abrir pasta, menu do botão direito,
Atualizações, Contas, Definições e Atualizar biblioteca. Mostra `PASS`/`FAIL` por cada
verificação e termina com erro se alguma falhar.

## É seguro?

- **Nunca abre jogos, launchers nem a Steam.** Todas as ações com efeitos (`action:run`,
  `steam:keepUpdated`, logins, escolher ficheiro, `shell.openExternal/openPath`) são trocadas
  por um gravador antes de a app arrancar (`isolate.cjs`). O teste só confirma *que ação* a
  app teria pedido (ex.: `steam://install/244210`).
- **Não mexe nos teus dados.** Copia `library.json`, `settings.json` e `metadata.json` para
  uma pasta temporária nova (as contas ligadas não são copiadas), usa só essa pasta e
  apaga-a no fim. Se a pasta não estiver dentro da pasta temporária do sistema, a app recusa
  arrancar.
- Corre ao lado da app normal (`npm run dev`) sem lhe tocar.

## Como correr

```
npm run test:pc
```

Faz `npm run build` e depois `node test/pc/run.mjs`. Portas usadas: 9230 (processo
principal) e 9333 (janela); podes mudar com `GH_TEST_MAIN_PORT` / `GH_TEST_RENDERER_PORT`.

Algumas verificações dependem dos jogos que tens (ex.: o arranque pelo exe quando o link da
Epic falha precisa de um jogo Epic instalado com `launchFallback`). Se faltar, aparece como
`FAIL` com a razão.
