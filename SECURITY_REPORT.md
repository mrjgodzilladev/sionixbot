# SECURITY_REPORT — SionixBot 3.0.0 (candidata)

Iniciativa Quality & Experience · Governança GOV-SIONIX-002
Branch: `feature/sionixbot-v2` · Commit-base: `f738f37247f0…`
Método deste relatório: evidência reproduzível, somente agregados. Nenhum valor de
registro, identificador ou credencial é reproduzido neste documento.

Estados permitidos: `OPEN`, `IN_PROGRESS`, `FIXED`, `VERIFIED`, `BLOCKED`, `WONT_FIX`.

---

## Fase 0 — Reconhecimento e privacidade (2026-12-12)

### SEC-HIST-01 — Blobs históricos `data/sionix.db-wal` e `data/sionix.db-shm`
- **Prioridade:** P0 (bloqueio de release) · **Estado:** `FIXED` — reescrita executada em 2026-12-12 sob autorização explícita do responsável (gate da Fase 0); plano/ensaio em `HISTORY_REMEDIATION_PLAN.md`. Resíduo de purge no GitHub tratado em SEC-HIST-01R.
- **Descrição:** Os blobs foram adicionados em `88abb61`, preservados em `36e13bf` e
  removidos da árvore em `43e06ea`, mas permanecem alcançáveis no histórico.
  Estão contidos em `main`, `feature/sionixbot-v2`, `feature/sionixbot-modern-v1` e
  nas refs de PR #1/#2 do remoto. O repositório é **público**.
- **Evidência (metadados):**
  - WAL: 333.752 bytes, blob `ada17be01b9c…`, SHA-256
    `cfde07935f1f…`.
  - SHM: 32.768 bytes, blob `baac0fc02a56…`, SHA-256
    `e2de70ea06ef…`.
  - Nenhum outro banco (`.db/.sqlite/.wal/.shm`) existe no histórico; nenhum
    `.env`/`config.json` jamais foi rastreado. O `.gitignore` atual cobre
    `*.db`, `*-wal`, `*-shm`, `.env*` e `config.json`.
- **Método de inspeção:** blobs extraídos apenas localmente para diretório
  temporário isolado, analisados por script (agregados), e destruídos ao final.
  Nada foi enviado a serviços externos; nenhum valor foi impresso.
- **Natureza determinada (WAL):**
  - WAL válido (SQLite, page size 4096, 81 frames, 35 commits, 22 páginas);
    o mapa de páginas mais recente reconstrói 22/22 páginas (módulo base nunca
    foi publicado; os frames contêm a evolução desde a criação do schema).
  - Conteúdo: 16 linhas no total em 8 tabelas (afk 1, giveaway_entries 2,
    giveaways 2, poll_votes 2, polls 3, stats_mod 3, tickets 2, warns 1);
    freelist = 0; análise de **todas** as versões de frames encontrou apenas
    6 identificadores tipo snowflake distintos.
  - Escopo: **1 guild**, 3 contas de usuário distintas (colunas de usuário),
    timestamps (incl. decodificação temporal dos snowflakes) concentrados em
    2026-06-27..2026-10-25, com criação/uso do banco no mesmo dia do commit
    `88abb61` (2026-10-25) — padrão de banco de **teste/smoke do mantenedor**,
    incluindo os primeiros frames apenas de criação de schema, sem dados.
  - Texto livre: curto e genérico; células de pergunta de enquete (3/3),
    um motivo de warn (1/1) e um motivo em stats_mod contêm marcador de teste;
    comprimentos máximos pequenos (pergunta 5, prêmio 8, motivos ≤17).
  - **Credenciais: nenhuma.** Padrões de token Discord/MFA/JWT, e-mail e URL:
    0 ocorrências em todas as versões de frames e nas células reconstruídas.
    Nenhuma rotação de credencial é aplicável.
- **Natureza determinada (SHM):** índice wal-index correspondente ao mesmo WAL
  (`mxFrame=81`, `nPage=22`, sais coincidentes); 240 bytes não-zero em 32.768;
  **0 strings imprimíveis**. Nenhum dado de linha.
- **Causa-raiz:** commit inicial de lançamento incluiu a pasta `data/` de
  trabalho; a remoção posterior (`43e06ea`) removeu da árvore, não do histórico.
- **Impacto:** exposição pública histórica de identificadores Discord
  (guild/canal/mensagem/usuários de um ambiente aparentemente de teste do
  mantenedor) e de cadeias curtas de texto de teste. Sem credenciais, sem
  e-mails, sem conteúdo substantivo de comunidade de terceiros evidenciado.
  Risco residual baixo-moderado, mas identificadores online são dados pessoais;
  cópias em forks/clones/refs de PR persistem independentemente.
- **Correção executada (2026-12-12):** alternativa 1 aprovada pelo responsável.
  `git filter-repo --path data/sionix.db-wal --path data/sionix.db-shm
  --invert-paths` em clone fresh + push forçado explícito das 3 branches
  (detalhes e mapa antigo→novo em `HISTORY_REMEDIATION_PLAN.md`).
  Novos tips: `main` `be2bbf3`, `feature/sionixbot-modern-v1` `8b3a713`,
  `feature/sionixbot-v2` `2358634`. Commit `43e06ea` podado (ficou vazio).
  Clone local resetado para os novos tips (árvores idênticas) e expurgado
  (`reflog expire` + `gc --prune=now`); cópias temporárias destruídas.
- **Validação pós-push:** `ls-remote` com os 3 tips novos; PRs #1/#2 abertos com
  `headRefOid` novos; refs `pull/*/head` novas e `pull/*/merge` regeneradas com
  pais apenas na história nova; clone fresh sem nenhum objeto `*-wal/*-shm` e
  sem os dois blobs; fetch das refs merge pós-push igualmente limpo; `fsck`
  limpo local e no ensaio. Árvore do tip de `feature/sionixbot-v2` idêntica à
  anterior (`38c58016…`), ou seja, nenhum conteúdo de trabalho foi alterado.
- **Alternativas consideradas:** (1) reescrita — **adotada**; (2) aceite de risco
  documentado — não adotada; (3) híbrido — não adotado.
- **Rotação de segredos:** nenhuma necessária (nenhuma credencial encontrada).

### SEC-HIST-01R — Objetos inalcançáveis ainda retidos pelo GitHub (resíduo)
- **Prioridade:** P2 · **Estado:** `OPEN` (ação do proprietário)
- **Descrição:** após o force-push, os dois blobs antigos continuam
  recuperáveis pela API do GitHub por hash conhecido
  (`GET /repos/mrjgodzilladev/sionixbot/git/blobs/<sha>`), embora inalcançáveis
  de todas as refs. É o comportamento documentado pelo GitHub para objetos
  removidos por reescrita.
- **Correção pendente:** abrir chamado no suporte do GitHub
  (https://support.github.com) solicitando a remoção definitiva, informando:
  repositório `mrjgodzilladev/sionixbot`; 2 PRs afetados (#1, #2); primeiro
  commit alterado `88abb61337d3…`; tipo geral de
  dado: arquivos SQLite WAL/SHM históricos contendo identificadores Discord de
  um banco de teste (dados pessoais não rotacionáveis), sem valores anexados.
- **Critério de encerramento:** API por hash retornar 404 para os dois SHAs
  (estado passa a `VERIFIED` em SEC-HIST-01/SEC-HIST-01R). Até lá, o gate de
  release permanece explícito, mas as Fases 1–3 de código não criam nova
  exposição e podem prosseguir.
- **Riscos residuais conhecidos:** clones/forks de terceiros (forks = 0
  verificados); caches/screenshots externos não controláveis. Colaboradores
  devem recriar clones ou resetar — nunca mergear o histórico antigo.

### Varredura histórica de segredos em arquivos de texto
- 197 blobs de texto únicos (todas as revisões): tokens Discord/MFA/JWT/chaves
  AWS/chaves privadas/atribuições genéricas de segredo = **0 correspondências**.
  E-mails em blobs de texto = 0 (endereços de autor existem apenas em metadados
  de commit públicos do próprio repositório).

### Baseline de segurança da árvore atual (resumo; auditoria completa na Fase 1+)
- `npm audit --audit-level=high`: 0 vulnerabilidades.
- Studio: OAuth2 + PKCE S256 + CSRF + revalidação por guild documentados em
  `docs/AUDIT-V2.md` e cobertos por teste (`test/web.test.js`); será reauditado
  na Fase 1/3. Sem `.env`/`config.json` locais presentes.
- Intents mínimos explícitos em `src/index.js` (Guilds; demais sob flags).

### Pendências de segurança conhecidas (herdadas, a revalidar nas Fases 1–4)
- SB-04 (tempban), SB-10 (transcrições desabilitadas), SB-13 (lote/rate-limit do
  agendador), SB-15 (integração Discord real pendente), SB-18 (painéis V1
  suspensos) — ver `docs/AUDIT-V2.md`. Nenhuma reclassificação nesta fase.

## Decisão da Fase 0
Reescrita autorizada e executada (2026-12-12) com verificação pós-push completa
no nível de refs/clones; nenhum código foi alterado. Resta apenas o purge de
objetos inalcançáveis pelo suporte do GitHub (SEC-HIST-01R, ação do
proprietário). Ver `EXECUTION_REPORT.md` e `HISTORY_REMEDIATION_PLAN.md`.

---

## Fase 1 — Correções críticas (GOV-SIONIX-003)

> Correções locais (sem commit/push). Matriz completa em `TRACEABILITY.md`;
> evidências em `QA_REPORT.md`. Nenhum dado real foi usado em testes
> (adaptadores fictícios + SQLite temporário); nada foi transmitido externamente.


| ID | Risco corrigido | Correção | Estado |
| --- | --- | --- | --- |
| F1-TKT-01/05 | Operação com módulo desligado; equipe não notificada | gate `modules.tickets` (painel/abrir) + menção ao cargo; fechar existente preservado | FIXED |
| F1-TKT-02 | Divergência Studio×backend permitia ação exibida e rejeitada (e política opaca) | política única dono/suporte+MC/admin em `authorization.ts`; Studio alinhado (`admin`) sem conceder permissões amplas novas | FIXED |
| F1-TKT-03/04 | Ticket órfão/duplicado entre restarts | compensação no envio + índice único parcial (migração 5) com reconciliação | FIXED |
| F1-GW-01/02/03 | Sorteio com módulo desligado; zumbi `ended=0`; reexecução | gates criar/participar; terminais 10003/10008 sem inventar vencedores; idempotência + determinismo | FIXED |
| F1-MOD-01 | SQLite falhando pós-ban ⇒ moderador informado de falso fracasso | auditoria desacoplada: `op_id` idempotente (migração 6) + outbox JSONL (`0600`, fora do Git) + replay no boot | FIXED |
| F1-MOD-02 | Softban com unban falho = ban permanente silencioso | recuperação persistente verificada por marcador; divergência ⇒ revisão manual, sem reverter punição alheia | FIXED |
| F1-MOD-03/04 | Job zumbi de tempban; log podendo inverter resposta | cancelamento do job na falha do ban; log isolado em `finalizeModeration`/unwarn | FIXED |
| F1-LC-01 | Encerramento destruía cliente antes de drenar; trabalho aceito durante shutdown | ordem jobs→cliente→store, drenagem limitada, gate `isStopping` | FIXED |
| F1-LC-02 | Erros fatais engolidos (sem diagnóstico) | logger com stack + redação central (`core/redact.js`) | FIXED |
| F1-LC-03 | AutoMod afirmava remoção sem ela ter ocorrido | confirmação só após `delete()` OK; falha logada e comunicada | FIXED |
| F1-RET-01 | Crescimento invisível do SQLite | diagnóstico de capacidade por contagens (sem valores); proposta em `docs/retencao.md` | FIXED |
| F1-RET-02 | Retenção indefinida | proposta documentada, **sem** limpeza automática | OPEN (aprovação do mantenedor) |
| SEC-HIST-01R | Objetos históricos por hash via API do GitHub | purge pelo suporte (dono) | OPEN |

Notas de segurança da Fase 1:
- Nenhuma permissão administrativa ampla foi concedida: o novo caminho de
  administrador exige Gerenciar Servidor (já exigido pelo Studio) e continua
  exigindo bot capaz de gerenciar o canal; transcrições seguem desabilitadas.
- Logs de erro agora incluem stacks **redigidos** (tokens/JWT/MFA/Bearer/
  atribuições de segredo removidos por padrão no logger).
- O outbox de auditoria pode conter motivos de moderação (texto livre):
  arquivo `0600` em diretório `0700`, coberto pelo `.gitignore`, tratado como
  dado operacional sensível para backup/retenção futura.
- Isolamento entre servidores revalidado nos testes (guild/canal cruzados
  rejeitados em tickets, fila, votos e auditoria por `guild_id`).
- Sem novas dependências; `npm audit` segue em 0 vulnerabilidades.

Auditoria independente do diff (V4, somente leitura): **APROVADO COM RESSALVAS**,
sem achados críticos. O ALTO-01 (corrida na recuperação de softban) e os médios
(nota de auditoria na falha dupla, escritas do Studio durante shutdown, alerta
de moderação em falha de remoção) foram corrigidos e retestados antes do
encerramento; resíduos aceitos estão em `ARCHITECTURE_REVIEW.md`. Hashes
completos de blobs históricos foram truncados neste relatório enquanto
SEC-HIST-01R permanecer aberto (forma completa apenas no plano operacional
local da Fase 0).

---

## Fase 2 — Integridade, qualidade e resiliência (GOV-SIONIX-004)

| ID | Investigação/correção | Resultado | Estado |
| --- | --- | --- | --- |
| F2-V4-01 | Softban além da janela de 60 s (rate-limit, timeout desconhecido, crash, concorrência, TOCTOU verificação→unban) | Outcomes persistentes nomeados; sem desbanimento sob ambiguidade (marcador divergente ⇒ revisão; ban ausente ⇒ terminal). Janela residual verificação→unban documentada (Discord não oferece remoção condicional atômica) | FIXED (resíduo documentado) |
| F2-V4-02 | Shutdown: SQLite após fechamento, sinais repetidos, promessas pendentes | Tracking de operações (eventos+Studio) drenadas antes do close; repetição idempotente (pré-existente) | FIXED (resíduo: ops além do timeout, em ARCH) |
| F2-V4-03 | Outbox: concorrência, crash parcial, duplicação, disco/permissão, crescimento | Append íntegro sob repetição, reescrita atômica, teto 5 MiB, quarentena; garantia declarada = ao-menos-uma-vez + sink idempotente | FIXED |
| F2-V4-04 | Autorização diferenciada/menor privilégio | Admin = Gerenciar Servidor **+** Gerenciar Canais efetivo; dono do servidor via bitfield completo; suporte idem exigência efetiva | FIXED |
| F2-V4-05 | Migrações 5/6 (limpa/parcial/interrompida/repetida/legado/futura) | Matriz executada; rollback transacional comprovado | FIXED |
| F2-V4-06 | Órfãos de migração | Diagnóstico somente leitura no Studio; sem exclusão automática | FIXED |
| F2-V4-07 | Desempenho das correções | `BENCHMARK_REPORT.md`: sem regressão material; fsync só no fall-back | FIXED |
| F2-V4-08 | Segredos (logs/erros HTTP/Discord/outbox/testes) | Varredura: 0 padrões de token em `src/`; erros HTTP genéricos; `err.message` do Discord é texto da API (sem credenciais), delimitado pelo embed | FIXED |
| F2-V4-09 | Isolamento de testes | Individual + reverso + embaralhado: verdes sem alteração de harness nesta rodada | FIXED |
| F2-INT-01 | Integridade relacional/FK/`application_id` | `foreign_keys` ON (no-op hoje), estampa de identidade, relatório de órfãos somente leitura | FIXED |
| F2-BKP-01/02 | Backup/restauração/permissões | Identidade por era (não basta `tickets`); truncado/symlink rejeitados; `ensureDataDir` sem seguir symlink | FIXED |
| SEC-HIST-01R | Purge de objetos históricos no GitHub | — | OPEN (mantenedor) |
| F1-RET-02 | Política de retenção aprovada | Proposta vigente, sem implementação | OPEN |

Notas: outbox pode conter motivos de moderação em texto livre (arquivo 0600,
fora do Git, teto de tamanho) — tratar como dado operacional sensível no backup.
Nenhuma dependência nova; `npm audit` segue em 0 vulnerabilidades.

---

## Fase 4 — Validação final (GOV-SIONIX-006)

| ID | Verificação | Resultado | Estado |
| --- | --- | --- | --- |
| F4-V4-01 | Escopo de diagnósticos (`/status`) | Globais só para `STUDIO_OPERATOR_ID`; guild-scoped para admins/membros | FIXED |
| F4-V4-02 | Lock concorrente/conflito | Claim atômico, rollback em falha, unlock não sobrescreve mudança manual | FIXED |
| F4-V4-03 | Isolamento multi-guild no Studio | Teste concorrente com authorize atrasado: contagens por guild intactas | FIXED |
| F4-V4-09/10 | Segurança da distribuição e instalação limpa | Pacote sem segredos/dados (hits só fakes sintéticos); instalação isolada verde | FIXED |
| SEC-HIST-01R | Purge de objetos históricos no GitHub | — | OPEN (mantenedor) |
| F1-RET-02 | Política de retenção aprovada | Proposta em `docs/retencao.md`, sem ativação | OPEN |

Superfície nova da fase: subcomando `/config setmodulo` (mesma revalidação
ManageGuild + revisão otimista dos demais subcomandos de config). Nenhuma
credencial real foi usada em nenhum teste; integração real permanece PENDING
(`DISCORD_INTEGRATION_PLAN.md`).

---

## Fase 3 — Experiência e profissionalização (GOV-SIONIX-005)

Sem novas superfícies de privilégio: o Studio continua opcional e com as mesmas
guardan humanas (sessão, CSRF, autorização por guild revalidada); o Setup apenas
reagrupa campos existentes com o mesmo payload/validação de servidor. Pontos de
atenção tratados:

- **Diagnósticos:** `/status` separa visão pública (epêmera) de detalhes de
  instalação (só Gerenciar Servidor); o Studio segue sem métricas fictícias fora
  do demo — a pill de saúde reflete alertas reais da fila ou o modo simulado.
- **Alertas operacionais:** apenas no canal de logs já configurado pela guild,
  uma vez por estado terminal (dedup natural), sem conteúdo sensível além de
  IDs/ação já registrados na auditoria.
- **Outbox minimizado:** motivos com padrões de segredo redigidos e teto de
  500 caracteres antes de persistir (DB e arquivo); quarentena com teto e log.
- **Documentação pública:** LEIA-ME legado corrigido (não ligar todos os intents
  privilegiados; não usar Administrator por padrão); SECURITY.md descreve o
  histórico investigado sem expor valores. Nenhum contato/depoimento inventado.
- **Lock:** restauração fiel da permissão anterior do @everyone (migração 7)
  em vez de remoção indiscriminada; unlock legado sem registro mantém o
  comportamento anterior documentado.

Abertos: SEC-HIST-01R, F1-RET-02. Auditoria independente do diff da Fase 3
concluída em duas rodadas: ALTA inicial (`/embed` quebrado por TDZ na troca de
cooldown) corrigido com smoke de todos os comandos; re-revisão confirma
encerramento de A1 e dos médios, **sem riscos ALTOS remanescentes**.

---

## GOV-SIONIX-010 — QA Engine (segurança do próprio ferramental)

- Engine **offline por desenho**: nenhum executor autenticado existe; o modo
  real é apenas um conjunto de guardas (`assertRealModeAuthorized`,
  `assertBotIdentity`, `assertGuildAllowed`) que **recusam** operar sem
  autorização explícita, allowlist e conferência de identidade.
- Preflight recusa: token presente em modo offline, `QA_BOT_ADMINISTRATOR=1`,
  data dir fora de temp em offline e qualquer guild fora da allowlist.
- Cleanup só remove recursos marcados `qaCreated` pelo simulador; sem
  autorização explícita é dry-run (nenhuma mutação).
- Evidência do engine em `artifacts/` com modo `0600`; nenhum segredo é
  impresso (mensagens de erro truncam IDs). Nenhuma dependência nova.


---

## GOV-SIONIX-013 — Notas de segurança das entregas

- Doctor: sem rede, sem imports do runtime de conexão, segredos nunca
  impressos (testes com canário); leitura do banco só com WAL limpo via
  `immutable=1` (WAL ativo = BLOQUEADO, sem abrir).
- DATA_DIR: guarda anti-banco-vazio evita criação silenciosa; caminhos
  relativos ancorados na raiz (não no cwd); symlink não seguido p/ chmod.
- Pacote de produção: allowlist com aborto se `.env`/DB/WAL/outbox passarem;
  nenhum segredo arquivado nos ensaios (tokens sintéticos descartáveis).
- Sem dependências novas. SEC-HIST-01R e F1-RET-02 inalterados.


---

## Adendo GOV-SIONIX-014

Exclusividade operacional (lock SQLite dedicado, sem dependência nova);
permissões 0600 no arquivo do banco no boot (POSIX, só o próprio arquivo);
Support Report por allowlist com testes de canário; planejador de privacidade
somente-leitura (motor destrutivo fora do pacote, SB-PRIVACY-001); inventário
de proteção em repouso e avaliação de criptografia em
`DATA_STORAGE_SECURITY_REPORT.md` (sem SQLCipher/dependência nova).


---

## Adendo GOV-SIONIX-016 — isolamento de testes e lifecycle

- Runner oficial `scripts/run-offline.js`: classificação ancorada por argv,
  saneamento de credenciais/proxies, recusa de boot/register fora de
  namespace sem egress (`SB-ISO-001` documentado nos guias), supervisão de
  grupo de processos com repasse de sinais.
- Logger endurecido contra stdout fechado (EPIPE) e redação com teto de
  trabalho; `destroy` limitado a 5s no shutdown (login pendente não segura
  mais o encerramento).
- Motor experimental de exclusão com registro de fixtures por hash
  (pertencimento + nascimento), recusa de pré-v2 e de caminho padrão.
- Sem dependências novas; nenhuma credencial real em ensaio algum.

---

## Adendo GOV-SIONIX-017A

- Privacy Executor administrativo implementado localmente (plano v2 por
  hash de conteúdo, confirmação integral, lock+transação, bloqueio por
  impedimentos/outbox, recibo minimizado); execução apenas sintética.
  Retention Planner somente-leitura. Doctor check 7 de proteção de
  armazenamento (sinais verificáveis; nunca selo por declaração).
  Identidade de instalação/outbox contra reuso sequencial (SB-LOCK-004).
- Backup criptografado ensaiado com GnuPG sobre fixtures (`age` NOT_RUN
  neste host). Sem dependências novas; nenhuma credencial real em ensaio.
- SEC-HIST-01R e F1-RET-02 (expurgo) inalterados.
