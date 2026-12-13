# Desenvolvimento (DEVELOPMENT)

Guia para quem vai estudar, modificar ou usar o SionixBot como base de outro projeto. A arquitetura em si está em [ARCHITECTURE](./ARCHITECTURE.md); aqui é o dia a dia de quem mexe no código.

## Preparar o ambiente

```bash
git clone https://github.com/mrjgodzilladev/sionixbot.git
cd sionixbot
npm ci --ignore-scripts
npm run build
npm test
```

`npm test` compila e roda a suíte **offline** (isolamento de rede por construção). Nunca rode os ensaios que sobem o bot fora do executor offline oficial — token sintético de teste não é isolamento (ver [./desenvolvimento/testes-qa.md](./desenvolvimento/testes-qa.md)).

## Criar um comando (o caminho feliz)

1. Copie o exemplo comentado em `examples/comando-abracar.js` para `src/commands/util/` e ajuste o caminho do `require` de `../dist/core/embed` para `../../core/embed` (o arquivo explica).
   - O contrato real é o de qualquer comando existente (compare com `src/commands/util/ping.js`): um objeto com `data` (SlashCommandBuilder), `categoria` e `async execute({ client, interaction, message, isSlash })`.
   - Responda sempre com os helpers de `src/core/embed.js` (`sucesso`, `erro`, `aviso`, `base`) — o usuário vê explicação, nunca erro cru.
   - O exemplo é coberto por `test/docs-examples.test.js`: se o contrato mudar, o teste quebra e o exemplo precisa ser atualizado junto.
2. `npm run build` e rode os testes focados do comando.
3. Registre no servidor de laboratório (`npm run commands:register -- --guild ID --app ID`) — o registrador reconcilia a lista: comando removido do código sai do registro da guild (cobertura em `test/register-plan.test.js`).

## Módulos, serviços e banco

- **Módulos** (`src/modules`): funcionalidades que ligam/desligam por servidor pelo `/setup` (tickets, sorteios...). Um módulo desligado é respeitado em **todos** os pontos de entrada (comando, botão, evento) — confira os testes de `test/modules.test.js` ao adicionar um.
- **Tarefas agendadas**: lembretes, sorteios vencendo e revisões de ban temporário vivem na fila de `jobs` (lease, tentativas e tetos em `src/core/store.js`). Reutilize a fila; não invente `setTimeout` para trabalho que precisa sobreviver a um reinício.
- **Banco**: o acesso passa por `src/core` (`store.js`/`database.js`, sobre o adaptador `node:sqlite`). Comandos novos não abrem o SQLite por conta própria nem criam tabelas — usam as funções do core (exceção histórica: leituras pontuais do `/status` via handle compartilhado). Migrações novas entram no fim da cadeia existente (hoje até a versão 7), sempre transacionais.
- **Erros externos ambíguos** (a rede caiu no meio de um ban?): siga o padrão de `/softban` — confira o estado real uma vez, e se não der para conferir, mantenha a revisão agendada e registre "não confirmado". Nunca afirme sucesso sem evidência.

## Convenções

- Textos voltados ao usuário em **português brasileiro simples e natural**; comentários explicam *por quê*, não repetem o código.
- Mudança de comportamento pede teste de regressão offline. Nada de apagar teste para "ficar verde".
- Dados de teste sempre fictícios (IDs sintéticos); nenhuma credencial real em nenhum lugar.
- Antes de abrir ou atualizar uma Pull Request: `npm test`, `npm run doctor` e `node scripts/check-docs.js`.

Detalhe de arquitetura e QA: [./arquitetura.md](./arquitetura.md) · [./desenvolvimento/desenvolvimento.md](./desenvolvimento/desenvolvimento.md) · [./desenvolvimento/testes-qa.md](./desenvolvimento/testes-qa.md). Contribuindo: [../CONTRIBUTING.md](../CONTRIBUTING.md).
