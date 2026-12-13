# DATA_INTEGRITY_REPORT — Fase 2 (Ondas 2–3)

Escopo: auditoria do armazenamento SQLite do SionixBot (schema, transações, índices, constraints,
concorrência, versionamento, integridade relacional, WAL/limites) e da infraestrutura de
backup/restauração. Método: leitura do schema/código + fixtures sintéticas temporárias executadas em
`test/phase2-integrity.test.js` e `test/phase2-reaudit.test.js`. Nenhum banco real foi aberto.

## Mapa de relacionamentos (integridade lógica, sem FKs declaradas)

O schema **não declara FOREIGN KEYs**; a integridade referencial é garantida pela aplicação via
predicados `guild_id` em todas as consultas e pelas chaves/unicidades abaixo. `PRAGMA foreign_keys`
foi ligado na abertura (Fase 2) — hoje é no-op porque não há FKs; fica correto se forem adicionadas.

| Relação | Chave/unicidade existente | Integridade |
| --- | --- | --- |
| `giveaway_entries.giveaway_id → giveaways.id` | PK composta (giveaway_id,user) | aplicação insere só com sorteio existente; órfão detectável por `getIntegrityReport` |
| `poll_votes.poll_id → polls.id` | PK (poll_id,user) | idem |
| `suggestion_votes.suggestion_id → suggestions.id` | PK (suggestion_id,user) | idem |
| `tickets` | `channel_id UNIQUE`; 1 aberto/(guild,user) parcial; índices (guild,user),(guild,id) | invariantes fortes de aplicação+índice |
| `suggestions`/`polls`/`giveaways` | `message_id UNIQUE` | impede duplicidade por mensagem |
| `role_panels` | PK (guild_id,message_id) | escopo por guild |
| `jobs` | PK id; CHECK kind/status/attempts/json payload; índices due/lease/guild | máquina de estados persistente |
| `stats_mod.op_id` | índice único parcial | idempotência da auditoria/outbox |
| `guild_settings` | PK guild; CHECK json ≤32 KiB | idem |
| `warns`/`stats_mod`/`tickets` legados | índices (guild,user)/(guild,alvo) | linhas `guild_id NULL` possíveis só em legado — contadas no relatório de integridade |

Invariantes avaliadas e **não** adicionadas (decisão registrada):
- CHECK de domínio em `tickets.status`: exigiria reconstruir a tabela (SQLite não adiciona CHECK);
  a aplicação escreve apenas `aberto`/`fechado`. Benefício baixo vs. risco — **não migrar**.
- FKs declaradas: exigiriam reconstrução de várias tabelas e limpeza prévia de legados;
  a garantia atual (predicados + PKs + índices únicos + relatório de órfãos) é adequada ao escopo
  single-instance. **Não migrar** sem justificativa nova.

## Transações e concorrência

Toda a migração roda em uma única transação `BEGIN IMMEDIATE` (falha de DDL rola tudo para trás —
testado). Operações multi-statement críticas usam transação (`claimJob`, `scheduleGiveaway`,
`voteSuggestion`) ou statement único atômico (settings com revisão otimista, `closeTicket`,
`settleJob` com guarda de tentativa). WAL + `busy_timeout` 500 ms; escritor único por design.

## Migrações validadas (matriz executada)

| Cenário | Resultado |
| --- | --- |
| Instalação limpa (arquivo novo) | ✅ cria v6 completa, `application_id` estampado |
| Banco atualizado (reabertura ×2) | ✅ idempotente, sem erro |
| Parcial v5 (sem `op_id`) | ✅ aplica só migração 6 |
| Interrompida (falha de DDL no meio) | ✅ rollback total: `user_version` inalterado e índice da migração anterior ausente; após reparo, conclui |
| Legado v0 (só tabelas da migração 1) | ✅ migra preservando linhas (job `legacy-reminder:1` reivindicável) |
| Versão futura (99) | ✅ recusa fechada (“incompatível”), dados intactos |
| Duplicados pré-existentes (migração 5) | ✅ mantém o mais antigo aberto, fecha os demais com motivo registrado (Fase 1) |

## Backup e restauração (endurecido na Fase 2)

- Identidade por era: versão 0 exige o conjunto legado; ≥1 exige base (`warns`,`tickets`,`stats_mod`)
  + marcos (`jobs` ≥v2, `guild_settings` ≥v3); `application_id` não-zero divergente é rejeitado;
  versão futura rejeitada. Ter só `tickets` **não** é mais suficiente (testado).
- Integridade física (`quick_check`) verificada na origem e na cópia; arquivo truncado/corrompido é
  rejeitado (testado); destino existente/symlink é recusado com `wx` sem tocar o alvo (testado).
- Restauração sempre para arquivo novo (nunca sobrescreve). Backup usa a API online do SQLite
  (inclui WAL committed) — comportamento pré-existente mantido e coberto por teste.
- Limitações residuais: `foreign_key_check` é vacuoso sem FKs declaradas (a verificação real é o
  relatório de órfãos); `application_id` só vale para bancos abertos pelo código novo (legados têm 0
  e passam pela identidade de tabelas).

## Permissões de diretório (`core/data-dir.js`)

Criação com `0700`; diretório pré-existente frouxo é ajustado para `0700` **somente** no caminho
conhecido da aplicação; symlink não é seguido nem alterado (apenas aviso); falhas degradam para aviso
sem impedir a inicialização. Testado nos três casos. Arquivos de backup nascem `0600` (pré-existente).

## Diagnóstico operacional novo

- `store.getIntegrityReport()`: órfãos relacionais + linhas legadas sem guild + painéis suspensos
  (somente leitura; testado com órfãos injetados).
- `capacityReport` (Fase 1) + diagnóstico de órfãos de tickets no Studio (Fase 2, somente leitura).
- **Retenção:** nenhuma alteração de comportamento; proposta permanece em `docs/retencao.md`
  aguardando aprovação (F1-RET-02). O diagnóstico de capacidade funciona como dry-run manual:
  `npm run data -- report <db>` antes de qualquer decisão futura.

## Adendo Fase 3 — garantias impostas pelo banco vs. aplicação

| Garantia | Banco (schema) | Aplicação (código) |
| --- | --- | --- |
| Unicidade de mensagem (sorteio/poll/sugestão) | `message_id UNIQUE` | — |
| 1 ticket aberto por usuário/guild | índice único parcial (migração 5) | guarda em memória como otimização |
| Idempotência da auditoria | PKs + índice único parcial `op_id` | outbox+replay geram a operação; sink ignora duplicado |
| Jobs (estados/limites) | CHECK kind/status/attempts, `json_valid(payload)`, PK | claim/settle transacional, lease, backoff |
| Configurações por servidor | PK guild + CHECK JSON ≤32 KiB | revisão otimista (`revision`) contra escrita perdida |
| Escopo entre guilds | — (sem FKs) | **100% aplicação:** todo acesso filtra `guild_id` |
| Integridade referencial | — (sem FKs declaradas) | **100% aplicação** + `getIntegrityReport()` diagnóstico |
| Lock de canal | PK (guild,canal) `lock_state` (migração 7) | restauração fiel na aplicação |
| Identidade de backup | tabelas por era + `application_id` (validação na cópia/restauração) | `assertIdentity` em `sqlite-backup.js` |

Nenhuma reconstrução de tabela foi feita na Fase 3; a migração 7 é apenas
`CREATE TABLE IF NOT EXISTS` (aditiva, sem tocar dados existentes).

## Riscos residuais

- Sem FKs declaradas, escrita externa/corrupção pode criar órfãos — detectáveis, não prevenidos.
- Multi-instância continua fora de escopo (escritas concorrentes entre processos não suportadas).
- Unicidade de ticket aberto depende do índice parcial; bancos com duplicados pré-migração são
  reconciliados fechando os mais novos (canais correspondentes no Discord exigem limpeza manual —
  diagnóstico somente leitura entregue na Fase 2).
