# KNOWLEDGE_CENTER_REPORT — GOV-SIONIX-015 (Etapas D/E)

## Estrutura entregue (Markdown, sem framework, links relativos)

```
README.md                      porta de entrada (12 perguntas respondidas)
docs/README.md                 índice por nível (iniciante / operador / dev)
docs/inicio/                   zero: conceitos, guia Discord, glossário
docs/instalacao/               pacote, código-fonte, docker, linux-vps
docs/configuracao/             primeiros passos + referência .env completa
docs/comandos/                 referência dos 39 + tutoriais por objetivo
docs/studio/                   manual (demo x real, OAuth, segurança de rede)
docs/atualizacao/              resumo + ponteiro p/ MIGRATION_GUIDE canônico
docs/manutencao/               backup/recuperação, lock, Doctor, Support, desinstalar/transferir
docs/seguranca/                prevenção + incidentes (resumo c/ ponteiro)
docs/privacidade/              dados pessoais + Privacy Planner
docs/suporte/                  FAQ, erros por sintoma, como pedir ajuda
docs/empresas/                 avaliação e matriz de responsabilidades
docs/desenvolvimento/          arquitetura dev + testes/QA
docs/assets/                   capturas reais do Studio demo (sintéticas, rotuladas)
docs/*.md (legado)             guias anteriores mantidos/linkados, sem mover arquivos
```

## Inventário documental (classificação e destino)

| Documento | Classe | Destino |
| --- | --- | --- |
| `README.md` | manter/atualizar | reestruturado (12 perguntas, níveis, sem badges de estabilidade) |
| `MIGRATION_GUIDE.md` | manter (canônico) | resumo em `atualizacao/` aponta p/ ele |
| `docs/migracao.md` | redirecionamento | stub p/ o canônico (já era) |
| `docs/hospedagem.md` | manter/atualizar | hospedagem por ambiente c/ estados honestos |
| `docs/erros-operacionais.md` | manter (canônico de códigos) | `suporte/erros.md` é a árvore por sintoma |
| `docs/incidentes.md` | manter (canônico) | `seguranca/` resume + aponta |
| `docs/configuracao.md`, `permissoes.md`, `privacidade.md`, `retencao.md`, `dashboard.md`, `autenticacao.md`, `arquitetura.md`, `validacao.md`, `automacoes.md` | manter como referência existente | linkados do KC; `configuracao/referencia-env.md` é a referência nova de variáveis (fonte: código) |
| `docs/ADR-V2.md`, `AUDIT-V2.md`, `LEGACY-AUDIT.md`, `IMPLEMENTATION-STATUS.md`, `COMPARATIVO-V1-V2.md`, `BACKLOG-V2/V3.md` | preservar como relatório histórico | fora do caminho do iniciante (índice do KC não os mistura aos guias) |
| `LEIA-ME.txt` | manter (legado 2.1.0) | aviso já existia; ponteiro atualizado p/ o KC |
| Relatórios `*_REPORT.md` / `GOV-*.md` (raiz) | preservar como evidência técnica | **não** viram páginas de usuário; o KC linka os operacionais (SINGLE_INSTANCE etc. seguem como referência de engenharia) |

Sem mover/excluir arquivos: links antigos continuam válidos. Duplicação
resolvida por ponteiros (atualização, incidentes, erros) em vez de cópias.

## Materiais visuais

- Capturas reais do Studio **demo** (Playwright, viewport 1280×800 e 390×844, dados fictícios “Farol da Enseada”, selo “Demonstração — gateway simulado” visível): `docs/assets/studio-{desktop,mobile}.png` (~130 KB somados, incluídos no pacote).
- Diagramas Mermaid com explicação textual obrigatória ao lado (fluxos de instalação e do guia Discord).
- Nenhuma captura de Portal/usuário real foi fabricada: o guia do Discord é textual + diagrama rotulado.

## Verificação

`scripts/check-docs.js` (sem dependências): links relativos/âncoras de
`docs/**` + README + MIGRATION_GUIDE, fences, scripts npm citados e variáveis
da referência conferidos contra `package.json`/código/`.env.example`.
Resultado inicial: 2 links quebrados → corrigidos → limpo. Validação
completa em `DOCUMENTATION_VALIDATION_REPORT.md`.
