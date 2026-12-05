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
