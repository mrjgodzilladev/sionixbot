# ARCHITECTURE_REVIEW — SionixBot 3.0.0 (candidata), Fase 1

Governança GOV-SIONIX-003. Somente decisões introduzidas ou revisadas na Fase 1;
o desenho anterior consta de `docs/arquitetura.md`/`docs/ADR-V2.md`.

## Decisões (Fase 1)

### D1 — Política única de encerramento de ticket
`canCloseTicket` (`src/core/authorization.ts`) é a única fonte da regra para botão
e Studio: dono, **ou** membro do cargo de suporte com Gerenciar Canais no canal,
**ou** administrador (Gerenciar Servidor); sempre com ticket aberto na
guild/canal de origem e bot capaz de gerenciar o canal.
- O caminho web mantém uma guarda adicional (exige Gerenciar Servidor no ator),
  coerente com a camada de sessão do Studio, que já exige o mesmo para acesso.
- `server.js`/`community.js` alinhados: quem tem Gerenciar Servidor enxerga e
  aciona pelo Studio exatamente o que o backend aceita (`admin` em
  `discord-access`).
- Mudança de política deliberada: administradores não-membros do suporte agora
  encerram. Expectativas antigas em testes foram atualizadas com justificativa.

### D2 — Unicidade de ticket aberto no SQLite (migração 5)
Índice único parcial `(guild_id, user_id) WHERE status='aberto'` + reconciliação
pré-migração que fecha duplicados preservando o mais antigo. A guarda em memória
(`opening` Set) continua como otimização de instância única, mas a correção
sobrevive a restart/múltiplas instâncias. Documentado no código da migração.

### D3 — Auditoria de moderação desacoplada da ação (outbox)
Padrão: ação no Discord primeiro; auditoria tenta SQLite com `op_id` idempotente
(migração 6, índice único parcial, `INSERT OR IGNORE`); se o SQLite falhar, a
intenção vai para `data/audit-outbox.jsonl` (append `0600`, diretório `0700` na
criação) e é aplicada no boot (`replayOutbox` em `src/index.js`) e pode ser
replayada sob demanda. A resposta ao moderador só é de falha quando a ação no
Discord falha; pendência de auditoria é anotada na mensagem de sucesso.
- `finalizeModeration` centraliza auditoria + log em canal com falhas isoladas.
- O outbox está no `.gitignore` (nunca commitável).

### D4 — Recuperação de softban reutilizando a fila `tempban`
O job de recuperação é enfileirado **antes** do ban, com o marcador exato do ban
(`banReason`) + flag `softbanRecovery` no payload — sem alterar o `CHECK` de
`jobs.kind` (evita reconstrução de tabela). O scheduler só desbana se o motivo
atual for idêntico ao marcador; divergência ⇒ `review_required` (nunca reverte
punição posterior de outro moderador). Tempban comum mantém `review_required`
sem desbanir (SB-04 preservado).

### D5 — Encerramento ordenado com drenagem limitada e gate global
`lifecycle.js`: marca `stopping` imediatamente; drena jobs com timeout
configurável (10 s no `index.js`); destrói Studio/cliente; fecha o SQLite por
último e sempre. Handlers (`interactionCreate`/`messageCreate`) recusam trabalho
novo durante o encerramento. Erros de cada etapa são coletados (primeiro vence)
sem interromper as seguintes.

### D6 — Redação central no logger
`core/redact.js` remove padrões de token/JWT/MFA/Bearer/atribuições de segredo
de strings e de `Error.message+stack`. O logger aplica a redação a todo o
argumento textual/erro — stacks de erros fatais agora são preservados nos
handlers do `index.js` sem vazar credenciais.

### D7 — Diagnóstico de capacidade sem leitura de valores
`capacityReport` usa lista fixa de tabelas e apenas `count(*)`/`PRAGMA`s;
exposto como `store.getCapacity()`, CLI `data report` (read-only) e linhas no
diagnóstico do Studio (operador/demo). Base para qualquer expurgo futuro.

## Dívida técnica e impactos

- **Dívida D4:** `kind='tempban'` com flag carrega dois comportamentos
  (revisão manual × recuperação de softban). Evolução futura limpa exigiria
  reconstruir `jobs` para admitir `kind='softban-recovery'` — adiar até nova
  migração planejada; o comportamento atual está testado e isolado no scheduler.
- **Instância única:** `opening`/`closing` (tickets) e caches de cooldown/trust
  seguem em memória por processo. A correção de duplicidade não depende mais
  disso (índice + lease de jobs), mas multi-instância continua fora de escopo
  (documentado no prompt mestre).
- **Singleton de lifecycle em testes:** `--test-isolation=none` compartilha o
  estado `stopping`; `resetLifecycleForTests` existe para higiene de suíte.
- **Cosmético:** `logModeracao` agora recebe `acao` minúscula (`ban`, `kick`…)
  nos títulos de log em canal (antes capitalizado). Sem impacto funcional.
- **Demo do Studio** mantém `closeTicket` simulado próprio (não usa a política
  real) — aceitável por ser ambiente descartável/sintético, registrado aqui.
- **Outbox como arquivo:** se o disco falhar junto com o SQLite, o registro pode
  se perder (relatado no retorno `queued:false` e no log). Aceitável no escopo
  single-host; nenhuma dependência nova foi introduzida.

## Adendo — auditoria independente V4 (pós-implementação)

- **ALTO-01 corrigido:** graça de 60 s no `due_at` do job de recuperação de
  softban + resolução pelo estado real do job antes de responder ao moderador
  (`store.getJob`). Sem a graça, o loop podia reivindicar o job antes do ban
  existir (`stale` cancelaria a recuperação) ou correr com o unban imediato.
- **D3 estendido:** replay também em runtime (retry único agendado de 60 s após
  enfileirar), append com `fsync`, linhas malformadas vão para quarentena
  (`<outbox>.bad`) em vez de bloquear o replay, e `auditNote` traduz o estado
  real (gravada/pendente/falha dupla) para a mensagem ao moderador.
- **Studio no encerramento:** escritas HTTP recebem 503 enquanto `isStopping`
  (leituras seguem durante a drenagem, com o SQLite ainda aberto).
- **Resíduos aceitos (documentados, sem correção nesta fase):**
  - Comandos **já em execução** ao disparar o shutdown não são cancelados no
    meio: podem concluir a ação no Discord após o início da destruição do
    cliente; a auditoria correspondente cai no outbox por desenho. O fim da
    drenagem por timeout fecha o SQLite com jobs em voo — sem corrupção
    (SQLite síncrono/WAL; lease recupera), mas tentativas de job se esgotam
    após 5 claims e o job vai a `failed` visível no Studio (não silencioso).
  - Migração 5 fecha duplicados só no DB: canais órfãos no Discord exigem
    limpeza manual (raro; só bancos com duplicados pré-existentes).
  - Migração 6 sem guarda de idempotência de DDL: em fluxo normal a transação
    única a protege; estado artificial inconsistente falha fechado na abertura
    (preferível a corromper). Sem down-migration/backup pré-migração automáticos.
  - Hashes completos dos blobs históricos foram truncados em
    `SECURITY_REPORT.md` (higiene enquanto SEC-HIST-01R estiver aberto); a forma
    completa permanece apenas no plano operacional local da Fase 0.

## Impacto de segurança (resumo)## Adendo Fase 4 — decisões

- **D18 — Operador da instalação ≠ admin de guild:** diagnósticos globais
  (`/status`, contagens totais) exigem `STUDIO_OPERATOR_ID`; admin de guild vê
  apenas o escopo da sua guild. Revogação = trocar/remover a variável (sem
  estado persistido novo).
- **D19 — Lock com detecção de conflito:** `claimLockState`
  (`INSERT OR IGNORE`) resolve corrida lock×lock; unlock relê o overwrite e
  **não sobrescreve** alteração manual posterior (preserva revisão manual).
- **D20 — Distribuição por manifesto:** pacote montado a partir da lista
  versionada (`git ls-files -co` menos relatórios internos), com SHA-256 por
  arquivo; instalação limpa é o teste de aceitação do artefato.

## Impacto de segurança (resumo)

Superfície reduzida: política de ticket sem atalhos por rollout divergente,
nenhuma permissão ampla concedida nova (administrador = Gerenciar Servidor,
já exigido pelo Studio), segredos redigidos em logs, outbox fora do Git e com
permissões restritivas, nenhuma exclusão de dados implementada. Detalhes em
`SECURITY_REPORT.md`.

---

## Adendo Fase 3 — decisões de produto/UX

- **D13 — Alertas operacionais pelos canais existentes:** job exausto
  (`onFailed` do runner) e revisão de softban disparam **um** `logModeracao`
  no canal de logs da guild (se configurado). Deduplicação natural por estado
  terminal; sem novo canal, sem dependência, sem conteúdo além de IDs/ação.
  Falhas de alerta são best-effort e nunca derrubam o job.
- **D14 — Minimização no ponto de persistência:** `recordModerationAudit`
  redige padrões de segredo e trunca o motivo em 500 caracteres antes de DB e
  outbox — um único ponto cobre comandos e scheduler. Chamadores diretos
  históricos de `registrarAcao` (demo/benchmarks) ficam fora do caminho
  produtivo de moderação.
- **D15 — Migração 7 `lock_state`:** única migração nova da fase; guarda o
  valor anterior de `SendMessages` do @everyone por canal para o unlock
  restaurar em vez de limpar. Sem registro (locks legados), unlock mantém o
  comportamento anterior (documentado). Nenhuma outra tabela alterada.
- **D16 — Design system sem framework:** tokens CSS existentes formalizados
  (`DESIGN_SYSTEM.md`), agrupamento do Setup via `<fieldset>` nativo mantendo
  payload/validação idênticos; saúde do Studio derivada dos dados já servidos
  (`alerts`/`gateway`), sem endpoint novo.
- **D17 — Diagnóstico no Discord:** `/status` compõe sinais de fontes já
  existentes (gateway, `capacityReport`, contadores de jobs, integridade,
  intents do cliente, módulos da guild) com separação público/admin e saúde
  derivada — nunca decorativa.

---

## Adendo Fase 2 — decisões

### D8 — Máquina de estados do softban sem nova migração de `jobs`
Estados persistentes avaliados sobre a tabela `jobs` existente:
intenção (pendente, enfileirado antes do ban, com graça de 60 s) → execução
(`running` com lease) → confirmação (`done`/`softban_recovered` com auditoria) →
recuperação (tentativas com backoff em erros temporários) → revisão manual
(`done`/`review_required` ou `failed`). Um `kind` dedicado (`softban`) exigiria
reconstruir `jobs` para trocar o CHECK — sem benefício funcional sobre o outcome
nomeado, com risco de migração em bancos reais. **Decisão: manter
`kind='tempban'` + flag `softbanRecovery` + outcomes distintos**, revisitando
apenas se um novo kind for necessário por outro motivo. Resíduo inerente: entre
verificar o marcador e desbanir há uma janela TOCTOU que o Discord não elimina
(sem remoção condicional atômica); divergência ⇒ nunca desbana às cegas.

### D9 — Shutdown com rastreamento de operações
`trackOperation`/`drainInFlight` em `lifecycle.js`, aplicado nos handlers de
evento e nas requisições do Studio (roteador). Ordem: gate imediato → drena loop
de jobs → drena operações rastreadas (mesmo timeout) → destrói cliente/Studio →
fecha SQLite. Operações além do timeout são o resíduo aceito (erros contidos,
auditoria em outbox, jobs recuperáveis por lease).

### D10 — Autorização diferenciada (menor privilégio)
| Ator | Pode fechar ticket? | Base |
| --- | --- | --- |
| Dono do servidor | sim (via has() completo) | bitfield do dono inclui todas |
| Administrator (bit) | sim, se tiver MC efetivo no canal (overwrites ignorados p/ admin) | `permissionsIn` |
| Gerenciar Servidor | **somente com** Gerenciar Canais efetivo no canal | Fase 2 (antes: só MG) |
| Cargo de suporte | somente com Gerenciar Canais efetivo no canal | inalterado |
| Dono do ticket | sim (canal+botoeira do próprio ticket; bot exige MC) | inalterado |
| Demais | não | — |

### D11 — Integridade sem reconstrução de tabelas
Sem FKs declaradas e sem CHECKs novos por reconstrução: a garantia é
PKs/únicos/CHECKs existentes + predicados por guild + relatório de órfãos
somente leitura. `foreign_keys=ON` e `application_id` estampado preparam o
futuro sem mudar comportamento. Identidade de backup por era em
`sqlite-backup.js`; permissões de diretório via `data-dir.js` sem seguir symlink.

### D12 — Tipagem gradual
`redact.ts` como primeiro módulo convertido além dos dois originais;
contratos centrais documentados com JSDoc tipado (jobs, lifecycle, auditoria).
`checkJs` segue desligado globalmente — a evolução é por arquivo, sem suprimir
verificações existentes. Candidatos naturais seguintes: `guild-settings.js`
(já contratualmente tipado) e `job-loop.js`.
