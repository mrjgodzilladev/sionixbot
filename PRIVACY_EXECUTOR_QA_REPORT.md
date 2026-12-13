# PRIVACY_EXECUTOR_QA_REPORT — GOV-SIONIX-017A (§18/§24/§33)

Suítes: `test/privacy-executor.test.js` (27 testes, incl. regressões ALTA-A1/A2,
dimensão moderador e MÉDIA-B1 pós-auditoria), `test/retention-plan.test.js`
(15), `test/encrypted-backup.test.js` (5), acréscimos em
`test/single-instance.test.js` (identidade de outbox) e `test/doctor.test.js`
(check 7). Execução oficial via `scripts/run-offline.js` (host) e em
containers `--network none` (matriz §33). Fixtures exclusivas em `tmpdir`.

## Mapa PE-01…35

| ID | Cobertura | Resultado |
| --- | --- | --- |
| PE-01 | Planejamento não muta o arquivo principal (hash antes/depois) | PASS |
| PE-02 | Usuário inexistente → plano vazio legítimo + `NO_OP` | PASS |
| PE-03/04/05 | Escopo por guild; outra guild e terceiros preservados | PASS (teste integrado) |
| PE-06 | Titular como moderador desvinculado, não apagado | PASS |
| PE-07 | Texto livre: motivo do alvo excluído com a linha; motivos alheios retidos e declarados | PASS |
| PE-08 | Compartilhados: host desvinculado, entradas alheias e enquete retidos | PASS |
| PE-09 | Job pendente bloqueia sem mutação (hash idêntico) | PASS |
| PE-10 | Terminais: done/cancelled removidos; failed minimizado (sem message/channelId) | PASS |
| PE-11 | `op_id` de idempotência preservado na desvinculação | PASS |
| PE-12 | Outbox com matches bloqueia; arquivo byte-idêntico | PASS |
| PE-13 | Guarda de outbox ocupada → `SB-LOCK-003` | PASS |
| PE-14 | Plano adulterado: campo desconhecido → `SB-PRIVACY-003`; contagem alterada → `SB-PRIVACY-003` | PASS |
| PE-15 | Stale com contagens alteradas → `SB-PRIVACY-006` | PASS |
| PE-16 | Stale com contagens iguais (conteúdo trocado) → `SB-PRIVACY-006` | PASS |
| PE-17 | Schema divergente recusado (`SB-PRIVACY-002`) | PASS |
| PE-18 | Plano de outra instalação recusado | PASS |
| PE-19/20 | Falha injetada (`failAfter`) → `FAILED_ROLLED_BACK`, contagens integrais | PASS |
| PE-21 | Reaplicação legítima → `NO_OP alreadyApplied` | PASS |
| PE-22 | Reaplicação após mudança externa → stale (não alreadyApplied) | PASS |
| PE-23/24 | Lock ativo/concorrente → `SB-LOCK-001` (processo detém; lock é o mesmo mecanismo multiprocesso das suítes de instância) | PASS |
| PE-25 | Arquivo substituído pós-plano → estado divergente recusado (via hash de conteúdo/instalação) | PASS (PE-15/16/18 cobrem; troca de arquivo idêntica em conteúdo é indistinguível por desenho e inócua) |
| PE-26 | Symlink p/ fixture resolve ao domínio real do lock; nada criado no atalho | PASS |
| PE-27 | Diretório somente-leitura → `SB-LOCK-002`, sem mutação (skip sob root ✂ ambiente) | PASS host |
| PE-28 | Exit abrupto em transação aberta → journal recupera, nada aplicado | PASS (child process exit 42) |
| PE-29/30 | Backup restaurado reintroduz; replanejar+reaplicar remove de novo | PASS |
| PE-31 | `discord.external` classificado em todo plano; status nunca é sucesso integral | PASS |
| PE-32 | Recibo minimizado: escopo+quantidades+status, sem conteúdo bruto | PASS |
| PE-33 | Canário de token em motivo nunca aparece em recibo/erros | PASS |
| PE-34 | `src/index.js`, `src/web/**`, `src/commands/**` não referenciam o executor | PASS (varredura em teste) |
| PE-35 | Pacote experimental sem devDeps: executor/retenção presentes e operantes em instalação limpa (validação §31 em container sem rede); motor experimental ausente do tar | PASS (etapa de distribuição) |

## Mapa RP-01…24 (resumo; íntegra em `RETENTION_PLANNER_REPORT.md`)

RP-01 vazio · RP-02 terminais antigos · RP-03 pendentes bloqueados ·
RP-04 review via `op_id`/não-terminais · RP-05 idempotência protegida ·
RP-06/07 tickets aberto/fechado · RP-08 warns sem saída · RP-09 sugestões ·
RP-10 enquetes (proxy) · RP-11 sorteios+entradas · RP-12 compartilhados por
contagem · RP-13 outbox bloqueada · RP-14 datas inválidas · RP-15 fronteiras
+ calendário/bissexto · RP-16 preservação via revisão `op_id` · RP-17 legado ·
RP-18 WAL→INCONCLUSIVE · RP-19 DB ausente · RP-20/21 CLI/env recusam apply ·
RP-22 hashes inalterados · RP-23 relatório sem IDs · RP-24 pacote (dist
presente, requires só builtins, validado na instalação limpa). **Todos PASS**.

## Matriz e cobertura da etapa

Host (Node 26.13.1): 256 descobertos · 255 PASS · 0 FAIL · 1 SKIP (`age`
ausente) · 0 CANCELLED. Containers sem rede (22.18.0/22.24.0/24.0.0/24.24.0,
root, slim sem gpg): 256 · 250 PASS · 0 FAIL · 6 SKIP de ambiente
(2 permissões sob root, 3 gpg ausente, 1 age) · 0 CANCELLED — reconciliação
completa em `GOV016C_FINAL_RESIDUAL_REPORT.md`.
Cobertura (V8, arquivos carregados): executor-core 93,6% linhas (526/562) ·
100% funções (30/30); retention-core 91,6% (263/287) · 100% (9/9); identidade
77,9% (102/131) · 88,9% (8/9); CLIs finas têm linhas baixas por desenho
(spawn-testadas via subprocesso, como `privacy-plan`/`doctor` históricos).
Subprocessos de teste herdam env saneado e namespace do runner oficial.

## Mapa RE (restore/reaplicação, GOV-017AC §12)

RE-01 exclusão concluída (PE integrado) · RE-02 backup anterior preservado ·
RE-03 restore reintroduz (PE-25) · RE-04/09 plano antigo recusado em outra
instalação restaurada (SB-PRIVACY-006) · RE-05 novo plano válido · RE-06
reaplicação sintética · RE-07/08 outras guilds/terceiros preservados ·
RE-10 recibo jamais vira plano (SB-PRIVACY-003) · RE-11 sem recibo aplica ·
RE-12 interrupção/falha injetada → rollback (PE-19/20) e exit abrupto →
journal (PE-28) · RE-13 falha ao gravar recibo pós-commit reporta conclusão
(nunca FAILED_ROLLED_BACK) · RE-14 outbox pós-restore bloqueia ·
RE-15 mudança externa → stale (PE-22) · RE-16 restore de backup GnuPG +
reaplicação. Todos PASS (RE-16 com skip nomeado onde `gpg` está ausente).
