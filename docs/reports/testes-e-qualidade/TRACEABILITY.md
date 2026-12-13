# TRACEABILITY — Fase 1 (GOV-SIONIX-003)

Cada achado liga arquivos modificados, testes correspondentes, resultado e estado.
Estados: `OPEN`, `IN_PROGRESS`, `FIXED`, `VERIFIED`, `BLOCKED`, `WONT_FIX`.
`FIXED` = implementação + testes locais verdes. `VERIFIED` é reservado para
evidência externa (integração real/CI remota), ainda pendente na Fase 4.
SEC-HIST-01R (Fase 0) permanece `OPEN` em todos os relatórios.

| ID | Achado (resumo) | Arquivos | Testes | Estado |
| --- | --- | --- | --- | --- |
| F1-TKT-01 | Cargo de suporte não era mencionado (`allowedMentions.roles: []`) | `src/modules/tickets/index.js` | `test/phase1-tickets.test.js` (mention) | FIXED |
| F1-TKT-02 | Administrador via Studio: ação exibida, backend rejeitava; política divergente | `src/core/authorization.ts`, `src/modules/tickets/close.js`, `src/web/discord-access.js`, `src/web/server.js`, `src/web/community.js` | `test/authorization.test.js`, `test/modules.test.js`, `test/phase1-tickets.test.js` | FIXED |
| F1-TKT-03 | Falha no envio da mensagem inicial deixava canal+registro órfãos | `src/modules/tickets/index.js` | `test/phase1-tickets.test.js` (send-fail) | FIXED |
| F1-TKT-04 | Tickets duplicados após restart (guarda só em memória) | `src/core/store.js` (migração 5: reconciliação + índice único parcial), `src/modules/tickets/index.js` | `test/phase1-tickets.test.js` (unique + migration) | FIXED |
| F1-TKT-05 | `modules.tickets` ignorado em painel/abertura | `src/modules/tickets/index.js` | `test/phase1-tickets.test.js` (disabled; fechar liberado) | FIXED |
| F1-GW-01 | `modules.giveaway` ignorado ao criar/participar | `src/modules/giveaway/index.js`, `src/events/interactionCreate.js` | `test/phase1-giveaway.test.js` (create/entry) | FIXED |
| F1-GW-02 | Canal/mensagem apagados: erro permanente, `ended=0` eterno | `src/modules/giveaway/index.js` (estados terminais 10003/10008) | `test/phase1-giveaway.test.js` | FIXED |
| F1-GW-03 | Reexecução de encerramento não idempotente na função | `src/modules/giveaway/index.js` (guarda `ended`) | `test/phase1-giveaway.test.js` (idempotent + deterministic) | FIXED |
| F1-MOD-01 | Falha de auditoria SQLite virava “ação não aconteceu” | `src/core/moderation-audit.js` (novo), `src/core/store.js` (migração 6 `op_id`), `src/commands/mod/{ban,kick,timeout,clear,unban,warn,tempban,softban}.js`, `src/index.js` (replay no boot) | `test/phase1-moderation.test.js` (outbox/replay/ban) | FIXED |
| F1-MOD-02 | Softban: falha no unban = ban permanente silencioso | `src/commands/mod/softban.js` (job antes do ban), `src/core/scheduler.js` (verifica marcador → desbana ou `review_required`) | `test/phase1-moderation.test.js` (pending/done/recovery) | FIXED |
| F1-MOD-03 | Tempban com ban falho deixava revisão zumbi | `src/commands/mod/tempban.js` (`cancelJob` na falha do ban) | `test/phase1-moderation.test.js` (tempban) | FIXED |
| F1-MOD-04 | Falha de log em canal podia inverter a resposta (unwarn) | `src/commands/mod/unwarn.js` | suíte `modules.test` (carga) | FIXED |
| F1-LC-01 | Shutdown destruía cliente antes de drenar jobs; sem limite; handlers aceitavam trabalho durante encerramento | `src/core/lifecycle.js`, `src/index.js`, `src/events/interactionCreate.js`, `src/events/messageCreate.js` | `test/phase1-lifecycle.test.js`, `test/store.test.js` (ordem atualizada) | FIXED |
| F1-LC-02 | Erros fatais sem stack/diagnóstico | `src/core/logger.js`, `src/core/redact.js` (novo), `src/index.js` | `test/phase1-lifecycle.test.js` (logger/redact) | FIXED |
| F1-LC-03 | AutoMod confirmava remoção mesmo com `delete()` falhando | `src/events/messageCreate.js` (`tentarRemover`) | `test/phase1-lifecycle.test.js` (automod fail/ok) | FIXED |
| F1-RET-01 | Sem diagnóstico de capacidade; retenção indefinida | `src/core/store.js` (`capacityReport`), `src/data-cli.js` (`report`), `src/web/community.js`, `docs/retencao.md` (proposta) | `test/phase1-retention.test.js` | FIXED (diagnóstico) |
| F1-MOD-05 | Corrida loop×comando na recuperação de softban (auditoria V4 ALTO-01): job imediato podia virar `stale` antes do ban ou correr com o unban | `src/commands/mod/softban.js` (graça 60 s + relê job), `src/core/store.js` (`getJob`) | `test/phase1-moderation.test.js` (pending grace, not-pending, stale) | FIXED |
| F1-AUD-01 | Nota de auditoria desonesta na falha dupla; replay só no boot; outbox sem fsync/quarentena | `src/core/moderation-audit.js` (`auditNote`, retry 60 s, fsync, `.bad`), `src/commands/mod/*.js`, `src/commands/mod/unwarn.js` | `test/phase1-moderation.test.js` (auditNote, quarantine, double-failure) | FIXED |
| F1-LC-04 | Studio aceitava escritas durante a drenagem do shutdown | `src/web/server.js` (503 se `isStopping`) | `test/phase1-lifecycle.test.js` (studio gate) | FIXED |
| F1-LC-05 | Falha de remoção (AutoMod/Trust) não alertava a moderação no servidor | `src/events/messageCreate.js` (`alertarModeracao` via canal de logs) | `test/phase1-lifecycle.test.js` (automod alert) | FIXED |
| F2-V4-01 | Softban: estados/outcomes explícitos sem depender só da janela de 60 s | `src/core/scheduler.js` (`softban_recovered`), `src/core/job-runner.js` (outcome string persistido) | `test/phase2-reaudit.test.js` | FIXED |
| F2-A1-01 | Reauditoria V4 ALTA: graça ancorada no enqueue permitia claim pré-ban em operações >60 s; claim concorrente gerava falso "continua banido" | `src/commands/mod/softban.js` (reancora após ban, 10026=concluído, relê job), `src/core/scheduler.js` (`!ban` retry→revisão auditada), `src/core/store.js` (`rescheduleJob`), `src/core/job-runner.js` (log em `failed`) | `test/phase2-reaudit.test.js` (A1 ×3), `test/phase1-moderation.test.js` (expectativas atualizadas) | FIXED |
| F2-AUD-02 | Outbox: retry só no boot/one-shot, sem fsync de diretório, replay sem lock, quarentena sem teto (M3/M4) | `src/core/moderation-audit.js` (reagendamento, fsyncDir, lock+stale-reclaim, teto `.bad`) | `test/phase2-reaudit.test.js` (lock) + `test/phase1-moderation.test.js` | FIXED |
| F2-LC-02 | Shutdown: drenagem por snapshot único; eventos guildMember fora do tracking (M5) | `src/core/lifecycle.js` (loop de drenagem), `src/events/guildMember{Add,Remove}.js` | `test/phase2-reaudit.test.js` (spawn durante drenagem) | FIXED |
| F2-V4-02 | Shutdown: operações em voo rastreadas até o fechamento do SQLite | `src/core/lifecycle.js` (`trackOperation`/`drainInFlight`), `src/events/{interactionCreate,messageCreate}.js`, `src/web/server.js` | `test/phase2-reaudit.test.js` (drain + comando lento) | FIXED |
| F2-V4-03 | Outbox: concorrência, crash na compactação, crescimento, garantias honestas | `src/core/moderation-audit.js` (rename atômico, teto 5 MiB) | `test/phase2-reaudit.test.js` (100 appends, cap) | FIXED |
| F2-V4-04 | Autorização diferenciada (menor privilégio): adm exige Gerenciar Canais efetivo | `src/modules/tickets/close.js` | `test/phase2-reaudit.test.js` (MG sem MC nega) | FIXED |
| F2-V4-05 | Migrações 5/6: matriz limpa/parcial/interrompida/repetida/legado/futura | `src/core/store.js` (transação única) | `test/phase2-reaudit.test.js` (matrix) | FIXED |
| F2-V4-06 | Diagnóstico somente leitura de tickets/canais órfãos | `src/core/store.js` (`listOpenTickets`), `src/web/community.js` (security) | `test/phase2-reaudit.test.js` (security rows) | FIXED |
| F2-V4-07 | Desempenho medido (fsync/índices/recuperação) | `scripts/benchmark-phase2.js`, `BENCHMARK_REPORT.md` | benchmarks 3× (Onda 6) | FIXED |
| F2-V4-08 | Redação revisada (logs/erros HTTP/Discord/outbox/testes) | varredura registrada em `QA_REPORT.md` | suíte + grep (0 padrões em `src/`) | FIXED |
| F2-V4-09 | Isolamento de testes (ordem/cache/singletons) | harness por arquivo + reset de lifecycle | individual + ordem reversa + embaralhada (todos verdes) | FIXED |
| F2-INT-01 | Integridade relacional diagnosticável; FK pragma; identidade `application_id` | `src/core/store.js` (`getIntegrityReport`, APP_ID, FK ON) | `test/phase2-integrity.test.js` | FIXED |
| F2-BKP-01 | Restauração exige identidade por era (não basta `tickets`) | `src/core/sqlite-backup.js` (`assertIdentity`) | `test/phase2-integrity.test.js` (foreign/app-id/legacy/truncado/symlink) | FIXED |
| F2-BKP-02 | Permissões de diretório em instalações antigas/novas sem seguir symlink | `src/core/data-dir.js` (novo), `src/core/database.js` | `test/phase2-integrity.test.js` (ensureDataDir) | FIXED |
| F2-JOB-01 | Resiliência de jobs (claim único, settle falho, lease, duplicado) | `src/core/job-runner.js` | `test/phase2-integrity.test.js` + `test/store.test.js` | FIXED |
| F2-TYP-01 | Tipagem incremental (TS em redact + JSDoc de contratos) | `src/core/redact.ts`, JSDoc em `job-runner.js`/`lifecycle.js`/`moderation-audit.js` | typecheck + suíte completa | FIXED |
| F3-V4-01 | Handler de interações: caminhos de autorização/mutação/falha sem cobertura | `test/phase3-ux.test.js` (handler), `src/events/interactionCreate.js` (sem mudança de comportamento) | P3 (8 testes de handler) | FIXED |
| F3-V4-04 | Alertas operacionais só no Studio | `src/core/scheduler.js` (`alertar`+`onFailed`), `src/core/job-runner.js` | P3 (alerta softban-review, onFailed once) | FIXED |
| F3-V4-05 | Privacidade do outbox (motivo livre) | `src/core/moderation-audit.js` (redact+truncate 500) | P3 (minimização db+arquivo) | FIXED |
| F3-UX-01 | /status sempre "tudo certo"; sem módulos/intents/fila | `src/commands/util/status.js` (reescrito) | P3 (status admin/não-admin) | FIXED |
| F3-UX-02 | !lock não destrancava por prefixo e destruía restrição prévia | `src/commands/mod/lock.js`, `src/core/store.js` (migração 7 `lock_state`) | P3 (preserva deny; legado limpa) | FIXED |
| F3-UX-03 | Cooldowns silenciosos; help anunciava comandos desativados; enquete truncava opções; botinfo versão fixa; sorte pool vazio silencioso | `src/core/cooldown.js` (`aguardar`), comandos util/mod/social, `help.js`, `enquete.js`, `botinfo.js`, `sorte.js`, `serverinfo.js`, guards `historico/warns` | P3 (help, enquete), suíte completa | FIXED |
| F3-ST-01 | Studio: saúde indistinta, Setup sem grupos, tokens hardcoded | `web/studio.js` (pill de saúde, grupos+dicas), `web/studio.css` (tokens, checkbox, legend) | Playwright 6/6 (incl. grupos/teclado/responsivo) | FIXED |
| F3-DOC-01 | Docs desatualizadas/inseguras (CachyOS, Administrator nos legados, config.json) | `README.md`, `LEIA-ME.txt`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md` | links internos verificados (0 quebrados) | FIXED |
| F4-V4-01 | /status expunha contagens globais a admin de guild | `src/commands/util/status.js` (operador via STUDIO_OPERATOR_ID) | `test/phase4-validation.test.js` | FIXED |
| F4-V4-02 | Lock: corrida e órfão em falha; overwrite manual posterior sobrescrito | `src/commands/mod/lock.js` (claim+rollback+conflito), `src/core/store.js` (`claimLockState`) | `test/phase4-validation.test.js` + `test/phase3-ux.test.js` | FIXED |
| F4-V4-03 | Studio mono-guild não exercitava troca rápida/atrasos | `test/phase4-validation.test.js` (2 guilds, authorize atrasado) | P4 (isolamento) + W (existentes) | FIXED |
| F4-V4-04 | Smoke não provava comportamento por comando | `COMMAND_MATRIX.md` + comportamento em `test/phase4-validation.test.js` (ping/8ball/embed/slowmode/clear via matriz) | P4 + suíte completa | FIXED |
| F4-V4-05 | Migração 7 sem matriz dedicada | `src/core/store.js` (migração 7 aditiva) | `test/phase4-validation.test.js` (v6→v7, rollback, preservação) | FIXED |
| F4-V4-06 | Throttle de alertas podia ocultar o primeiro alerta | `src/core/scheduler.js` (bucket por guild+ação, 60 s) | revisão na auditoria final | FIXED |
| F4-V4-07 | 56,9→~62 ms: regressão ou variância? | `BENCHMARK_REPORT.md` (5 reps, medianas/faixas) | benchmarks (Onda 4) | FIXED |
| F4-V4-08 | /setup é diagnóstico+guia, não assistente completo; módulos só via Studio | `src/commands/config/config.js` (`/config setmodulo`), `src/commands/config/setup.js` | `test/phase4-validation.test.js` (setmodulo) | FIXED |
| F4-V4-09 | Conteúdo do pacote candidato | `DISTRIBUTION_REPORT.md`, `artifacts/sionixbot-candidate.tar.gz` + manifesto | varredura + instalação limpa (103 testes no pacote) | FIXED |
| F4-V4-10 | Instalação limpa sem dependências ocultas | pacote extraído em dir temporário: ci+build+testes+demo 200 | validação registrada | FIXED |
| GOV10-QA-01 | Skill compartilhada de QA | `.agents/skills/sionixbot-qa/SKILL.md` | revisão V4 (pendente) | FIXED |
| GOV10-QA-02 | QA Engine offline (simulador, preflight, runner, cleanup) | `qa-engine/*.js` | `test/qa-engine.test.js` (9) | FIXED |
| GOV10-QA-03 | Matriz INT-01…50 classificada + INT-41 corrigido | `DISCORD_INTEGRATION_MATRIX.md`, `qa-engine/scenarios.js` | runner standalone (11 PASS, 39 NOT_RUN) | FIXED |
| GOV10-QA-04 | Baseline/perf pré-pós engine sem regressão | `BENCHMARK_REPORT.md` (adendo) | benchmarks 3× pré/pós | FIXED |
| F1-RET-02 | Política aprovada como diretriz; implementação não autorizada | `docs/retencao.md` | — | OPEN (implementação) |
| SEC-HIST-01R | Objetos históricos ainda recuperáveis por hash via API do GitHub | `SECURITY_REPORT.md` (Fase 0) | verificação manual pós-purge | OPEN (dono) |

Notas de escopo preservadas:
- Transcrições seguem desabilitadas (nenhuma alteração de política nesta fase).
- Módulo desligado impede operações **novas**; encerramento de ticket existente e
  conclusão de sorteio existente prosseguem (recuperação, não abandono).
- Nenhuma exclusão de dados foi implementada na Onda 5.


---

## GOV-SIONIX-013 — Rastreabilidade das entregas

| Entrega | Código | Testes | Evidência |
| --- | --- | --- | --- |
| Adaptador SQLite + engines | `src/core/sqlite-adapter.js` (3 imports), `package.json` | suíte em 22.18/24.0 (containers), probe comportamental | `NODE_COMPATIBILITY_REPORT.md` |
| DATA_DIR + guarda | `src/core/data-dir.js`, `database.js`, `moderation-audit.js` | `test/gov013-datadir.test.js` (5+1 skip CI) | `DATA_DIRECTORY_REPORT.md` |
| Doctor | `src/doctor.js`, script `doctor` | `test/doctor.test.js` (10) | `DOCTOR_REPORT.md` |
| Pacote de produção | `scripts/package-production.js` | ensaio em diretório vazio (omit=dev) | `PRODUCTION_DISTRIBUTION_REPORT.md` |
| Safe Update | `MIGRATION_GUIDE.md` (canônico), `docs/migracao.md` (ponteiro) | ensaio legado→pacote + falhas injetadas | `SAFE_UPDATE_REPORT.md` |
| Docker/hospedagem | `docker/Dockerfile`, `.dockerignore`, `docs/hospedagem.md` | build podman + recriação de container | `DATA_DIRECTORY_REPORT.md` |
| CI matriz | `.github/workflows/ci.yml` (local) | — (remota NOT_RUN p/ diff novo) | `NODE_COMPATIBILITY_REPORT.md` |


---

## GOV-SIONIX-014 — rastreabilidade

| Entrega | Código | Testes | Relatório |
| --- | --- | --- | --- |
| Single-instance | `src/core/instance-lock.js`, `database.js`, `lifecycle.js`, `index.js`, `data-cli.js` | `test/single-instance.test.js` | `SINGLE_INSTANCE_REPORT.md` |
| Doctor concorrente | `src/doctor.js` (check 4 v2) | `test/doctor.test.js` | `DOCTOR_REPORT.md` |
| Support Report | `src/support-report.js` | `test/support-report.test.js` | `SUPPORT_REPORT_DESIGN.md` |
| Catálogo de erros | `docs/erros-operacionais.md` + prefixos SB-LOCK/RUNTIME | suíte (mensagens) | idem |
| Planejamento de privacidade (dry-run) | `src/core/privacy-plan.js`, `src/privacy-plan.js` | `test/privacy-erasure.test.js` | `DATA_SUBJECT_ERASURE_REPORT.md` |
| Motor de aplicação (só teste) | `scripts/privacy-erasure-apply.js` (fora do pacote) | idem | idem |
| Incidentes | `docs/incidentes.md` | — (documento) | idem |


---

## GOV-SIONIX-016 — rastreabilidade

| Entrega | Código | Testes/ensaios | Relatório |
| --- | --- | --- | --- |
| Isolamento obrigatório | `scripts/run-offline.js` | `test/offline-isolation.test.js`, suíte em netns | `OFFLINE_TEST_ISOLATION_REPORT.md` |
| Lifecycle de rede | `src/core/logger.js`, `redact.ts`, `src/index.js` (destroy limitado) | `test/logger.test.js`, ensaios netns | `NETWORK_LIFECYCLE_REPORT.md` |
| Confinamento do motor | `scripts/privacy-erasure-apply.js` (registry+realpath) | `test/privacy-erasure.test.js` | `DATA_SUBJECT_ERASURE_REPORT.md` |
| Doctor honesto s/ lock | `src/doctor.js` (AVISO) | `test/doctor.test.js` | `DOCTOR_REPORT.md` |
| Validação integral | jornadas JI-01…12 (fixtures/containers) | suítes + ensaios registrados | `RELEASE_CANDIDATE_VALIDATION_REPORT.md` |
| Performance/resistência | perfis + soak 5 min netns | `scripts/benchmark-profiles.js`, soak descartável | `PERFORMANCE_AND_RESISTANCE_REPORT.md` |

---

## GOV-SIONIX-017A (local)

| Requisito | Implementação | Evidência |
|---|---|---|
| G-16 executor produtivo (parcial) | `src/core/privacy-executor.js` + CLI, plano v2 por conteúdo | PE-01…35 `test/privacy-executor.test.js` |
| F1-RET-02 planejador (parcial) | `src/core/retention-plan.js` somente-leitura | RP-01…24 `test/retention-plan.test.js` |
| Criptografia verificável (§5c) | Doctor check 7 + estratégia `ENCRYPTION_INFRASTRUCTURE_REPORT.md` | `test/doctor.test.js` (host: AVISO honesto) |
| Backup criptografado | procedimento + ensaio GnuPG sintético | `test/encrypted-backup.test.js` (`age` NOT_RUN) |
| V4-FINAL-01…05 | matriz reconciliada, E2E isolado, identidade de outbox, proveniência/métricas | `GOV016C_FINAL_RESIDUAL_REPORT.md` |
| SEC-HIST-01R | ação manual do mantenedor (inalterado) | `GOV-SIONIX-017A.md` |
