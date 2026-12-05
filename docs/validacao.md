# Validação da V1

CachyOS, Linux x64, Node.js 26.13.1 e npm 12.2.3. HEAD local `19f21c3632e8c6418ae4b1c70b06d5839c8437a5`, com alterações de trabalho na branch `feature/sionixbot-modern-v1`.

| Verificação | Resultado local |
| --- | --- |
| `npm ci --ignore-scripts` | 28 pacotes instalados pelo lockfile |
| `npm run typecheck` | Aprovado |
| `npm test` | 14 testes aprovados. SQLite temporário e adaptadores fictícios. O loader registrou 39 comandos em memória |
| `npm run build` | Aprovado |
| `npm audit` | 0 alertas no lockfile final |
| `git diff --check` | Aprovado |

GitHub Actions foi configurado com `contents: read`, checkout sem credenciais persistentes e Actions fixadas por SHAs verificados. A execução remota está pendente. Não foi aberto gateway ou sessão da API Discord. O teste de tickets usa um adaptador em memória, e o de recuperação usa arquivos SQLite sintéticos.

Para repetir o benchmark:

```bash
npm run --silent benchmark
```

A métrica de inicialização cobre o carregamento do núcleo de armazenamento e a abertura de SQLite com migrações. O teste de interação mede a decisão de autorização de fechamento. A fila de 500 tarefas usa um adaptador externo sem latência e é acionada diretamente. O teste de memória força GC antes de cada amostra. CPU ociosa inclui cinco consultas do agendador em aproximadamente 2,5 segundos. Use `artifacts/benchmarks.json` para ver as medidas exatas da execução local. Esses números representam trabalho local em uma máquina e não descrevem latência da API Discord nem capacidade de hospedagem.

[Checkout pinado](https://github.com/actions/checkout/commit/11bd71901bbe5b1630ceea73d27597364c9af683) · [Setup Node pinado](https://github.com/actions/setup-node/commit/49933ea5288caeca8642d1e84afbd3f7d6820020)

## Validação local da V2

`npm ci --ignore-scripts`, `npm run typecheck`, `npm test`, `npm run benchmark` e `env CHROMIUM_BIN=/usr/bin/chromium npm run test:e2e`. Para navegador gerenciado pelo Playwright, instale Chromium com `npx --no-install playwright install chromium` e omita CHROMIUM_BIN.

### Roteiro para integração autorizada

1. Em uma aplicação de teste exclusiva, configure callback e instale o bot em uma comunidade descartável. Registre os comandos apenas nessa aplicação.
2. Entre com dois usuários de teste, um administrador e um membro comum. Teste acesso, logout, revogação de permissão e referência a outra guild.
3. Edite a configuração simultaneamente em duas sessões e confirme que a segunda escrita antiga recebe conflito.
4. Abra e encerre tickets, compare usuário titular e suporte, confira referências, crie painel de cargos em canal público e altere as permissões do cargo.
5. Simule lembrete, verifique cancelamento e recuperação após reinício, e observe uma expiração de tempban aguardando revisão sem remoção automática.
6. Revise erros de API e preserve somente evidência fictícia ou redigida. Registre separadamente a CI remota e o resultado da integração.
