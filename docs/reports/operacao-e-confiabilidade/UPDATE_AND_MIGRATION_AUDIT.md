# UPDATE_AND_MIGRATION_AUDIT — GOV-SIONIX-012 (Etapa F)

> Evidências: suíte existente (store.test, phase2-integrity, phase2-reaudit
> migration matrix, phase4-validation v6/v7 matrix) + ensaio fresco E-02
> (jornada 2.1.0→candidata em CLI, banco sintético com o DDL exato da 2.1.0)
> + ensaio de downgrade E-10b (código 2.1.0 real em container Node 20).

## 1. Versões que existem (nada inventado)

| Versão | Fonte | Estado |
| --- | --- | --- |
| 2.1.0 | `main` (be2bbf3), `better-sqlite3`, sem versionamento de schema (`user_version=0`), **sem `data-cli`/backup** | Legada; instalações existentes são o público de migração |
| 3.0.0 (candidates intermediárias) | 8b3a713, 2358634 (ancestrais) | Schema já versionado (1→…) |
| 3.0.0 candidata atual | be8b8e9, schema v7 | Alvo deste audit |

**Resposta à questão específica:** os comandos `npm run data -- backup|restore`
**não existem na 2.1.0** (árvore `main:src/` não tem `data-cli.js` nem
`sqlite-backup.js`). A migração, porém, **não depende do runtime legado**:
`copyDatabase` (candidato) lê qualquer arquivo SQLite legado pela API online
de backup — provado em E-02 (backup do legado **antes** de migrar, com o
processo legado parado). O procedimento correto é: parar 2.1.0 → backup com a
CLI **nova** (checkout novo ao lado) → migrar a cópia → comparar inventário.

## 2. Inventário de preservação (resultado de E-02 + leitura do código)

Classificação: **P** preservado integralmente · **M** migrado · **T** transformado ·
**R** requer revisão · **X** incompatível/invisível · **—** não se aplica.

| Elemento | Classe | Detalhe comprovado |
| --- | --- | --- |
| `.env` | P (manual) | Nunca tocado pelo código de migração; risco é do usuário sobrescrever no update ZIP (SquareCloud commit idem) |
| `config.json` (2.1.0) | R | Importação opcional única (`IMPORT_LEGACY_CONFIG=1` + `GUILD_ID`), `INSERT OR IGNORE` — não sobrescreve; exige decorar desligar a flag |
| Banco SQLite principal | M | v0→v7 em transação única; contagens por tabela idênticas antes/depois (E-02: warns 3, tickets 4, reminders 5, giveaways 3, suggestions 1, polls 1, stats_mod 2, tempbans 1) |
| WAL/SHM | R | Não migrar arquivos soltos: parar processo limpo ou usar backup online (docs/migracao.md já diz; E-02 usou API) |
| `guild_settings` | M (novo) | Nasce vazio; config legada só via importação acima |
| Canais/cargos (Discord) | R | Nada é criado/apagado pela migração; painéis de cargos legados ficam suspensos → recriar com `/rolebutton` |
| Categorias de ticket | R | Seleção no Discord deve ser refeita em `/setup` se a config não importada |
| Tickets | T | Abertos preservados; duplicados abertos do mesmo usuário reconciliados (mais antigo aberto; demais `fechado` c/ motivo registrado). Canais duplicados no Discord continuam existindo p/ limpeza manual |
| Painéis (mensagens antigas) | R | Registro por guild/canal/mensagem; painel legado sem aprovação = suspenso de propósito |
| Avisos (warns) | P | Linhas intactas; escopo por guild mantido (E-02: GA=2, GB não vaza) |
| Histórico de moderação (stats_mod) | P+M | Intacto; ganha `op_id` (v6) p/ idempotência futura |
| Sorteios | M+T | Ativos viram jobs `legacy-giveaway:*`; encerrados ficam só na tabela; participante (entries) preservado |
| Enquetes/votos, sugestões/votos | P | Intactos; órfãos pré-existentes são detectados pelo relatório de integridade (E-02 achou 1 proposital) |
| Lembretes | M+T | Válidos (guild+user+expiry) viram jobs `legacy-reminder:*`; **vencidos inclusive** viram job devido e disparam na 1ª passagem do scheduler (entrega atrasada imediata — comportamento a avisar **antes**, não depois); sem guild/user/expiry ficam fora dos jobs (linha preservada na tabela legada) |
| Jobs | M (novo) | Fila persistente nasce na v2; legados acima |
| Tempbans legados | R (preservado, **não** migrado) | Sem marca verificável do ban ativo → nenhuma job criada (E-02: 0 jobs tempban); ficam p/ revisão manual. **Não** afirmar que tempbans “migram” |
| Estados de lock | M (novo) | `lock_state` nasce na v7 (sem lock prévio a preservar) |
| Outbox de auditoria | — | Conceito novo; replay no boot; não existe legado |
| Backups | R | Formato novo validado por identidade+integridade; backup **da** 2.1.0 só via CLI nova sobre cópia parada |
| Arquivos personalizados (imports, assets) | R | Nenhuma varredura automática — risco do update manual sobrescrever |
| Config da hospedagem | R | `squarecloud.ignore`/`discloud.config`/egg vars são do operador |

## 3. Cenários ensaiados × planejados

| Cenário | Status | Evidência |
| --- | --- | --- |
| Migração limpa v0→v7 | ✅ Executado | E-02 (contagens iguais, v7, dados escopados) |
| Migração incremental (v5, v6 parciais) | ✅ Suíte | phase2-reaudit matrix; phase4 v6→v7 |
| Interrompida (rollback transacional) | ✅ Suíte | phase2-reaudit “interrupted rollback”; phase4 “interrupted DDL rollback” — transação única desfaz tudo |
| Repetida (reabrir v7) | ✅ Executado | E-02 reopen: jobs estáveis (4), sem duplicar |
| Schema desconhecido/muito novo (v99) | ✅ Executado | E-02: `createStore` recusa “incompatível”; backup recusa; `report` read-only funciona (útil p/ Doctor) |
| Banco corrompido/lixo | ✅ Executado | E-06: recusa c/ causa preservada + ponteiro p/ docs |
| Config inválida | ✅ Parcial | suíte (settings validados); import legado exige ID válido/arquivo ≤32KiB (config.js) |
| Referências órfãs | ✅ Executado | E-02 integrity report detecta órfão de voto |
| Tickets duplicados | ✅ Executado | E-02 reconciliação idêntica à suíte phase1 |
| Jobs/outbox pendentes na virada | ✅ Por desenho+suíte | lease recupera; outbox replay no boot; restart recovery testado (phase6) |
| Backup ausente/inválido/truncado | ✅ Suíte+E-08 | restore rejeita estrangeiro/truncado/symlink; disco cheio recusa e limpa parcial |
| Disco cheio em escrita runtime | ⚠️ Parcial | E-08 foi no backup; escrita contínua = erro SQLite cru (catálogo Fase 3) |
| Erro de permissão (data ro) | ✅ Executado | E-06 recusa com mensagem honesta |
| **Downgrade** (código novo→antigo) | ✅ Executado | E-10b (profundidade declarada: boot legado até a recusa de token, **sem login**; leitura do DB): 2.1.0 abre v7 sem derrubar tabelas, mas **jobs e guild_settings ficam invisíveis** (legado lê `reminders`/`config.json`); boot ainda **cria** `config.json` do example. Risco maior que "invisível": o scheduler legado **re-dispara** reminders/tempbans das tabelas legadas preservadas → duplicidades se o operador já resolveu pelo novo. Rollback correto = restaurar backup pré-migração (validado em E-02 passo 4, v0 restaurado intacto) |
| Rollback | ✅ Executado | E-02 restore do backup pré-migração → contagens v0 idênticas |
| Update com customizações | 🧪 Planejado | Safe Update deve inventariar arquivos modificados (Fase 2); hoje é manual |
| ZIP sobre instalação viva | ⚠️ Risco provado | E-03 (sem dist/build) + sobrescrita SquareCloud (§4 do installation report) |

## 4. Limites honestos da migração

1. **Estado no Discord não volta com restore do SQLite**: ban aplicado,
   canal apagado, cargo removido continuam como estão no Discord. Restaurar
   banco antigo pode ressuscitar jobs/tickets já resolvidos manualmente lá
   fora — o scheduler só reconcilia parte disso (tickets via canal, tempban
   via marcador). Runbook deve mandar conferir o Discord após restore.
2. Lembretes/sorteios vencidos legados disparam ao subir (não são
   descartados) — avisar antes, não depois.
3. Tempbans legados nunca desbanem automaticamente: ação manual do operador.
4. Canais de ticket duplicados reconciliados no *banco* continuam fisicamente
   no Discord até limpeza manual.
5. `config.json` legado pode conter referências de outra guild: import só com
   origem confirmada (docs/migracao.md:4).
6. Abrir um schema "recusado" **não é intocado**: `createStore` regrava
   pragmas/`application_id`/WAL (store.js:135) antes de checar `user_version`
   (l.138). Ensaios e o futuro Safe Update/Doctor devem pré-checar versão em
   read-only e operar sobre cópias (como E-02 fez).

## 5. Veredito da Etapa F

O **motor** de migração está entre as partes mais sólidas do produto
(transacional, versionado, com recusa honesta de schema novo/corrompido e
backup consistente). O **processo** de atualização é o elo fraco: manual,
multi-documento, com riscos de sobrescrita (ZIP/SquareCloud) e sem ensaio
automatizado pré-troca. Daí o Safe Update (próximo documento) como Fase 2 —
não por defeito do motor, mas da operação ao redor dele.


---

## Adendo GOV-SIONIX-013

Procedimento consolidado no `MIGRATION_GUIDE.md` canônico (22 passos,
perfis Zip/Git/container/DATA_DIR, alerta p/ clones pré-remediação) e
ensaiado de ponta a ponta com o **pacote de produção** (legado→backup CLI→
migração em cópia→rollback), incluindo falhas injetadas (tar truncado,
checksum adulterado, config legada malformada, schema futuro, EBADENGINE).
Ver `SAFE_UPDATE_REPORT.md`.
