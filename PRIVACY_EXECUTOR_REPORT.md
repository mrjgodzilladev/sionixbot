# PRIVACY_EXECUTOR_REPORT — GOV-SIONIX-017A (Ondas 3 + §§10–21)

> **Implementado localmente; execução destrutiva apenas sobre fixtures
> sintéticas nesta etapa. Nenhum dado real foi excluído.** A capacidade é
> administrativa, offline e sob demanda — o bot/Studio/Discord não a
> acionam (PE-34). G-16 avança para **parcialmente atendido** (ver gates):
> falta versionamento/distribuição/decisão do mantenedor e, em operação
> real futura, autorização própria por operação.

## Arquitetura (`src/core/privacy-executor.js` + `src/privacy-executor.js`)

Separação explícita: **planejar** (leitura; pode criar metadados de
coordenação identidade/marcador) → **revisar** (plano v2 humano-legível) →
**confirmar** (`--confirm` com o hash integral) → **aplicar** (lock +
transação + revalidação) → **recibo minimizado**. O executor **deriva**
todas as operações de tabelas internas validadas: campos desconhecidos,
categorias forjadas ou contagens adulteradas são recusados
(`SB-PRIVACY-003`); nenhum SQL vem do plano; não há `--force`, ativação por
ambiente ou escopo curinga. O motor experimental de `scripts/` permanece
confinado a testes (fora do pacote); o planejador v1 (`privacy:plan`)
continua somente-leitura e agora aponta para o executor.

### Plano vinculado ao estado (PRIV-06 corrigido)

`stateHash` = SHA-256 sobre escopo + `user_version`/`application_id` +
identidade da instalação (hash) + hash do schema + **hash de conteúdo por
categoria** (linhas ordenadas do escopo: identidade e campos, hasheados —
nunca impressos) + retrato da outbox (existência/tamanho/SHA-256). Mudança
que preserva contagens mas altera conteúdo/identidade muda o hash →
`SB-PRIVACY-006` (stale). Com o hash conferindo, contagens/hashes do
documento do plano são conferidos contra o estado (adulteração → recusa).

### Inventário e política por categoria

| Categoria | Ação do executor | Preserva terceiros? |
| --- | --- | --- |
| `warns` (alvo) | DELETE (motivo sai com a linha) | — registro do titular |
| `warns` (moderador) | DEIDENTIFY_LIMITED (`moderator_id`→marcador) | aviso de terceiro preservado; motivo permanece (autoria dele sobre terceiro) |
| `stats_mod` (alvo/moderador) | DEIDENTIFY_LIMITED; `op_id` preservado (idempotência) | trilha preservada; reidentificação por contexto é limite declarado |
| `tickets` (dono) | DELETE (registro local; canal vive no Discord=EXTERNAL) | — |
| `tickets.closedBy` | DEIDENTIFY_LIMITED | registro de atendimento preservado |
| `tempbans` | **BLOCKED_REVIEW** | nunca cancela operação; bloqueia aplicação |
| `afk` | DELETE | — |
| `suggestions` (autor) | DEIDENTIFY_LIMITED_REVIEW: autoria→marcador e **conteúdo redigido** (casca compartilhada); votos do titular removidos com ajuste dos contadores | **votos de terceiros sobre ela preservados** (V4-017A-01); sugestões alheias intactas |
| `suggestions.receivedVotes` | RETAIN_REVIEW (permanecem com a casca; contagem no plano é informativa) | idem |
| `suggestion_votes`/`poll_votes`/`giveaway_entries` próprios | DELETE | participações alheias intactas |
| `polls` | (sem campo de host no schema) votos próprios deletados; enquete retida | registro compartilhado retido |
| `giveaways.host` | DEIDENTIFY_LIMITED_REVIEW (host→marcador; sorteio/entradas retidos; `draw_seed` intocado p/ não invalidar sorteio em curso) | entradas alheias preservadas |
| `jobs` pendentes/running do titular | **BLOCKED_REVIEW** | nunca conclui/cancela por exclusão |
| `jobs` terminais | MINIMIZE: done/cancelled DELETE; failed payload **reconstruído por allowlist** só com `{userId: marcador}` (ALTA-A1: sem `motivo`/`moderatorId`/aninhados — lista-negra foi refutada em auditoria e substituída) | jobs alheios intactos |
| `jobs` do titular como **moderador** (`$.moderatorId`, ex.: softban do alvo alheio) | pendentes **BLOCKED_REVIEW**; terminais MINIMIZE como acima | job do alvo preservado até concluir |
| `reminders` legado (tabela retida na migração v2) | DELETE por guild+usuário (ALTA-A2: inventário completo) | outras guilds/usuários intactos |
| `guild_settings`/`role_panels` da guild | RETAIN_STRUCTURAL (contexto no plano) | configuração da comunidade não é do titular |
| Outbox | MANUAL_BLOCKING: matches do titular bloqueiam; arquivo jamais tocado | auditorias alheias intactas |
| Discord | EXTERNAL (sempre declarado) | ações externas são do operador no Discord |

"Anonimizado" nos textos = **desvinculação limitada**, nunca garantia de
anonimização irreversível (PRIV-01: motivos/timestamps/contexto podem
reidentificar em comunidades pequenas — registrado como revisão quando
importar, sem tentativa de varredura automática de linguagem natural).

### Execução (§§15–16)

Lock operacional do DATA_DIR (+ guarda da outbox externa, mesma ordem em
todos os caminhos) → identidade/marcador da outbox → `BEGIN IMMEDIATE` →
revalidação de estado/hash/impedimentos **dentro** da transação →
operações parametrizadas em ordem votos→próprios→jobs→desvinculações →
pós-verificações (zeramento acionável, FK check, quick_check) → COMMIT.
`PRAGMA secure_delete=ON` apenas na conexão da aplicação (reduz resíduo
forense nas páginas ativas; **sem** promessa de apagamento físico — WAL,
snapshots e backups seguem limitações declaradas, PRIV-05; sem VACUUM
automático). Falha no meio → rollback integral (`FAILED_ROLLED_BACK`).
Reaplicação: hash zerado com plano acionável prévio → `NO_OP alreadyApplied`
(revalidação de estado, sem contornar identidade); plano vazio legítimo →
`NO_OP` distinto; qualquer outro desvio → stale recusado.

### Outbox, backups e dados externos (§§19–20)

- Outbox: existência + hash entram no plano; matches do titular (alvo ou
  moderador) **bloqueiam**; identidade divergente bloqueia (`outbox.identity`);
  quarentena/malformadas são contadas como pendência do arquivo (operador
  reconcilia pelo fluxo normal). Nenhuma atomicidade distribuída é prometida.
- Backups: intocados por desenho. Restore anterior reintroduz dados
  (provado PE-25); o recibo minimizado (operação opaca, escopo, quantidades,
  status, integridade) é o instrumento do operador para replanejar/reaplicar
  após restore — IDs do escopo são necessários a esse fim e o recibo deve
  ser protegido/guardado com retenção própria justificada (sem
  tombstone-banco de identificadores).
- Discord: mensagens/canais/bans/publicações permanecem **external**;
  status de sucesso é `COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING`, nunca
  "integral", enquanto essa classe existir.

## Confinamento dos ensaios (§17)

Harness cria fixtures em `tmpdir` exclusivos; nenhuma pasta `data/` real é
montada, nenhum `.env` real é lido pelos ensaios destrutivos e o executor
recusa banco inexistente, schema ≠ atual, `application_id` divergente,
outra instalação e estado divergente — sem nunca executar contra um alvo
real "para provar" a proteção (negativos usam fixtures sintéticas
representando banco padrão/externo/troca/alias). O executor **não** tem
registry de fixtures: é ferramenta produtiva por desenho (identidade de
instalação + plano + confirmação + lock); nesta etapa a autorização do
mantenedor restringe a execução a fixtures, e essa fronteira está declarada
aqui e no relatório de QA — capacidade implementada ≠ aplicação autorizada.
