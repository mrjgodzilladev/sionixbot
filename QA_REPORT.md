# QA_REPORT — SionixBot 3.0.0 (candidata), Fase 1

Governança GOV-SIONIX-003 · Branch `feature/sionixbot-v2` @ `2358634` (+ alterações locais não commitadas)

## Baseline (Fase 0) vs. encerramento da Fase 1

| Verificação | Fase 0 | Atual (Fases 1–2) |
| --- | --- | --- |
| `npm run typecheck` | OK | OK |
| Testes unitários/integração (`npm test`) | 17/17 | **95/95** (Fases 1–3) |
| Playwright (`npm run test:e2e`) | não executado | **2/2** (desktop + mobile) |
| `npm run build` | OK | OK |
| `node --check` (web/studio.js + arquivos alterados) | OK | OK (`.ts` validado via tsc) |
| `npm audit --audit-level=high` | 0 vulnerabilidades | 0 vulnerabilidades |
| `git diff --check` | — | limpo |
| CI remota (GitHub Actions) | não executada | **não executada** (push não autorizado; passos espelhados localmente) |

Fase 1: 40 novos (tickets 7 · sorteios 6 · moderação 12 · lifecycle/automod 12 · retenção 3).
Fase 2: +23 (reauditoria 8 + integridade/backup/jobs 8 + correções A1/M3–M5/R1 7).
Fase 3: +15 (interações/alertas/privacidade 8 · lock/status/help/enquete 4 · smoke+lock-rollback+lease 3). Total 95.

## Protocolo por onda (reproduzir → corrigir → simular falhas → regressão)

### Onda 1 — Tickets e autorização
- Reprodução pré-fix: menção ao cargo suprimida (`roles: []`), módulo sem
  checagem, administrador rejeitado após o Studio exibir a ação, falha de envio
  inicial sem compensação, duplicidade possível entre restarts — 6/7 testes novos vermelhos.
- Pós-fix: 7/7. Suíte completa verde após atualização intencional de 2 expectativas
  antigas que codificavam a política defeituosa (`modules.test` p/ administrador via
  Studio; nome da matriz em `authorization.test`).
- Auditoria da onda encontrou e corrigiu efeito colateral: demo do Studio criava
  2 tickets abertos p/ o mesmo usuário (agora barrado pelo índice único).

### Onda 2 — Módulos e sorteios
- Reprodução pré-fix: 5/6 vermelhos (criar/participar com módulo desligado criavam
  efeitos; canal/mensagem apagados lançavam erro e mantinham `ended=0`; reexecução
  editava de novo). Guarda determinística já passava.
- Pós-fix: 6/6, determinismo do sorteio preservado em reexecução (mesmos vencedores).

### Onda 3 — Moderação
- Reprodução pré-fix: 7/7 vermelhos (outbox inexistente; ban correto + auditoria
  falhando ⇒ mensagem falsa de fracasso; softban sem recuperação; job zumbi de tempban).
- Pós-fix: 7/7. Falhas simuladas: SQLite lançando erro (outbox + replay idempotente
  por `op_id`), outbox também falhando (relato honesto, sem exceção), desbanimento
  de softban com 429 (recuperação agendada), marcador de ban trocado por outro
  moderador (recovery **não** desbana → `review_required`).

### Onda 4 — Ciclo de vida e AutoMod
- Reprodução pré-fix: 9/9 vermelhos — incluindo **hang real de 126 s** no teste de
  drenagem sem timeout (processo encerrado manualmente; prova do defeito).
- Pós-fix: 9/9. Ordem jobs→cliente→store, drenagem limitada, gate de encerramento,
  stacks preservados com redação, AutoMod só confirma remoção após sucesso.

### Onda 5 — Retenção e capacidade
- Reprodução pré-fix: 3/3 vermelhos (sem diagnóstico). Pós-fix: 3/3.
- Nenhuma exclusão implementada; política apenas proposta (`docs/retencao.md`).

## Matriz de simulações obrigatória (prompt mestre §8.2) — recorte Fase 1

| Cenário | Resultado Fase 1 | Evidência |
| --- | --- | --- |
| Dois cliques rápidos em ticket | OK (1 canal) | `modules.test` (Set em memória) + índice único §Onda 1 |
| Falha ao enviar mensagem inicial | OK (compensação) | `phase1-tickets` send-fail |
| Cargo de suporte fecha ticket | OK | matriz `authorization.test` + `phase1-tickets` |
| Administrador encerra pelo Studio | OK (política unificada) | `modules.test` (web) + `discord-access`/`server` |
| Módulo desativado bloqueia operação | OK (tickets/sorteio; automod já gateava) | testes Ondas 1/2 + `automod.verificar` pré-existente |
| Mensagem de sorteio apagada | OK (terminal, sem vencedores inventados) | `phase1-giveaway` |
| Canal de sorteio removido | OK (terminal) | `phase1-giveaway` |
| Unban de softban falha | OK (recuperação persistente verificada) | `phase1-moderation` |
| SQLite falha após ban | OK (sucesso real informado; auditoria em outbox) | `phase1-moderation` |
| AutoMod não consegue apagar | OK (sem confirmação falsa) | `phase1-lifecycle` |
| Duas configurações simultâneas | OK (pré-existente, revisão otimista) | `config.test`/`store.test` (Fase 0, revalidado) |
| SIGTERM → encerramento controlado | OK em nível unitário (ordem+drenagem+gate); **sem teste de sinal real de processo** | `phase1-lifecycle` + `store.test` — limitação registrada |
| Job interrompido → recuperação | OK (lease expirado + retries) | `store.test` pré-existente + recovery softban |
| Banco corrompido → falha controlada | OK (pré-existente: quick_check na abertura; restore valida) | `store.test` — revalidado |
| Backup restaurado → integridade | OK (pré-existente) | `store.test` — revalidado |
| Intent necessário ausente → aviso claro | **Fora do escopo da Fase 1** (Fase 3) | pendente |
| Enquete com opções excedentes | **Fora do escopo da Fase 1** (Fase 3) | pendente |

## Falhas encontradas durante a validação (corrigidas no ciclo)

1. Fake de teste sem `permissions` no ator expôs leitura nova de administrador
   (`modules.test`) — fake corrigido; comportamento real (discord.js) sempre tem o campo.
2. IDs sintéticos alfanuméricos rejeitados por `resolverMembro` (exige dígitos) —
   harness ajustado para snowflakes sintéticos numéricos.
3. Cache de módulos entre arquivos (`--test-isolation=none`): mock de config vazou
   para `embed.js` — harness passou a forçar reload de `embed`/`confirm`/`logs`/`cooldown`.
4. Fabricação do estado pré-migração no teste de duplicados: `DROP COLUMN` bloqueado
   pelo índice dependente — índice removido antes no fabrico.
5. Flake de 1 caso: embeds do sorteio diferiam pelo timestamp ao virar o segundo —
   asserção passou a comparar título/descrição (conteúdo sorteado), não o objeto.
6. Demo do Studio violava o novo índice único de tickets — segundo ticket do demo
   passou a outro usuário sintético (E2E verde confirma).

Nenhum teste foi removido ou enfraquecido para obter aprovação; as duas expectativas
alteradas (`modules.test`, `store.test` ordem de shutdown) correspondem a mudanças
intencionais de política/comportamento aprovadas nas Ondas 1 e 4 e estão comentadas
no código de teste.

## Limitações

- Toda a validação é com **adaptadores fictícios e SQLite temporário**: integração
  real com Discord **não** foi executada nem aprovada (sem credenciais/ambiente
  descartável — Fase 4).
- SIGTERM/SIGINT não foram testados com sinal real ao processo; a ordem de
  encerramento foi validada em nível de unidade/fakes.
- E2E cobre apenas a demonstração do Studio (desktop/mobile), como na baseline.
- CI remota não executada nesta fase (sem push autorizado); os passos do workflow
  foram espelhados localmente com os mesmos comandos.

## Auditoria independente V4 (pós-implementação) e correções aplicadas

Auditoria somente-leitura do diff completo (veredito: **APROVADO COM RESSALVAS**,
nenhum crítico). Achados tratados antes do encerramento, com 8 testes novos:

- **ALTO-01 (corrida loop×comando no softban):** o job de recuperação tinha
  `due_at` imediato e podia ser reivindicado antes de o ban existir (⇒ `stale` e
  cancelamento) ou durante o desbanimento imediato. Correção: graça de 60 s no
  `due_at` + o comando só afirma o estado após reler o job (`getJob`): concluído
  ⇒ sucesso; pendente ⇒ aviso de pendência; outro estado ⇒ erro honesto de
  “recuperação não ativa”. Testes: graça no `due_at`, job não-pendente,
  `!ban` ⇒ `stale` sem desbanir.
- **MÉDIO-01 (honestidade da auditoria):** nota ao moderador passou a distinguir
  gravada/enfileirada/falha-dupla (`auditNote`); replay também ocorre em runtime
  (retry agendado de 60 s), não só no boot; `unwarn` entrou no mesmo padrão.
  Teste: ban com falha dupla de DB+outbox.
- **MÉDIO-02 (drenagem/Studio):** escritas do Studio recebem 503 durante o
  encerramento (teste dedicado). Resíduos aceitos e documentados em
  `ARCHITECTURE_REVIEW.md` (comandos já em voo; tentativas de job).
- **MÉDIO-03 (AutoMod/Trust):** falha de remoção agora alerta a moderação no
  canal de logs configurado (teste dedicado), além de avisar o autor sem
  falsa afirmação.
- **Baixos:** quarentena de linhas malformadas do outbox (`.bad`) + `fsync` no
  append; `warn` com contagem isolada da gravação; texto honesto no ticket com
  falha de envio; redação JSON/`Authorization` e objetos no logger;
  `audit-outbox.jsonl` fora do Git em qualquer diretório.

Após as correções: **57/57 testes** (execução repetida 2× sem flakes) e
Playwright **2/2** novamente. A afirmação anterior da matriz sobre a recuperação
de softban foi rebaixada até a correção do ALTO-01 e só então restabelecida com
os testes de corrida acima.

---

## Fase 2 — Reauditoria e resiliência (resultados)

Baseline reproduzida antes de alterar (57/57 + typecheck). Final da Fase 2:
**73/73 testes** (16 novos: reauditoria 8, integridade/backup/jobs/permissões 8),
Playwright 2/2, typecheck/build/audit/sintaxe/diff-check verdes.
CI remota e integração real com Discord: **não executadas** (sem autorização).

### Cobertura (Node V8 nativo, sem dependências novas)

Comando: `NODE_V8_COVERAGE=<dir> npm test` + `node scripts/coverage-report.js <dir>`
(scripts versionado e reproduzível). Medição sobre `dist/` (sem source maps;
linhas pelo menor range V8 que contém cada linha — método conservador).

| Escopo | Linhas | Funções |
| --- | --- | --- |
| **Total dist/** | **64,2% (2473/3852)** | **71,5% (304/425)** |
| tickets/close | 97,7% | 100% |
| moderation-audit | 93,8% | 88,9% |
| lifecycle | 93,6% | 94,7% |
| job-runner | 94,4% | 83,3% |
| store | 92,6% | 70,0% |
| sqlite-backup | 93,8% | 64,3% |
| data-dir | 85,7% | 100% |
| web/server (Studio) | 85,3% | 83,3% |
| web/community | 89,6% | 81,3% |
| scheduler | 63,6% | 50,0% |
| tickets/index | 71,7% | 55,6% |
| giveaway/index | 65,0% | 76,9% |

**Branches: não produzidos** pela cobertura crua do V8 (limitação registrada, sem
ferramenta nova). Caminhos críticos com menor cobertura: `scheduler.iniciar/parar`
e o perform de lembrete/sorteio via loop real (testados via `perform` direto e
loop no benchmark, não via `iniciar`), `comandoPainel` de tickets, subcomandos de
`sugestao`/`enquete` e handlers de botão do `interactionCreate` (32% de linhas —
a maioria dos branches é exercitada indiretamente pelos testes de módulo, mas o
handler em si só tem testes de gate/participação). Meta de 100% explicitamente
**não** perseguida.

### Reauditoria V4 da Fase 2 — achados e correções

Primeira revisão do diff da Fase 2: **REPROVADO para encerramento formal por um
único ALTA (A1)**, sem críticos. Correções aplicadas e retestadas antes desta
versão do relatório:

- **A1 (corrida pré-ban do softban):** a graça de 60 s era ancorada no enqueue;
  ban lento (>60 s) ainda permitia claim pré-ban ⇒ `stale` cancelava a
  recuperação. Correção em três camadas: (1) reancoragem do `due_at` para
  `now+60s` **imediatamente após o ban confirmado** (`rescheduleJob`, síncrono);
  (2) `!ban` nas tentativas 1–4 vira retry temporário (503/backoff), nunca
  cancelamento imediato; na 5ª, revisão manual auditada; (3) unban concorrente
  (10026) conta como concluído nos dois caminhos. Divergência de marcador também
  passou a ser auditada (`softban-review`), e jobs exaustos logam erro visível.
- **M1/M2:** resultado desconhecido do unban imediato é resolvido pela releitura
  do job; exaustão de tentativas não é silenciosa (log + estado `failed` visível).
- **M3:** replay reagenda retry quando restam pendências (boot e runtime).
- **M4:** `fsync` de diretório após append/rename; lock de replay com reclaim
  após 60 s; quarentena `.bad` com teto; arquivo pré-existente frouxo é apertado.
- **M5:** drenagem em loop por snapshots (operações nascidas durante a drenagem
  são aguardadas); eventos de membro gateados/rastreados.
- **B1/B5/B6:** cancelamento do job no ramo `changed`; migração 5 NULL-safe
  (`IS`); comentário da política em `authorization.ts` preciso.

Duas expectativas dos testes da Fase 1 foram atualizadas por mudança intencional
de semântica (auditoria também na revisão; `!ban` = retry até a 5ª tentativa) —
intenção original preservada (nunca desbana sem marcador). Nova rodada de
revisão solicitada ao mesmo auditor; este relatório será ajustado ao veredito.

**Cobertura final (suíte de 95 testes, re-medida): linhas 80,2% (3413/4253) · funções 77,5% (379/489)** — o handler de interações saiu de 32% para 58,7% de linhas com os testes da Onda 1.

**Pós-veredito (follow-up imediato aplicado):** o único resíduo MÉDIA apontado
(R1 — job `done`+`review_required` era lido como sucesso pelo comando) foi
corrigido checando `outcome === 'softban_recovered'`, junto do ban de resultado
desconhecido (confirma marcador antes de cancelar), do reagendamento no replay
bloqueado por lock e do log de expiração de lease — com 2 testes novos
(80/80 no total). **Confirmação final do auditor: R1 e residuais encerrados,
nenhum risco ALTO permanece; Fase 2 aprovada para encerramento com ressalvas.**

### Fase 3 — Onda 1/4/7 (interações, comandos, Studio)

Baseline reproduzida (80/80) e cobertura **recalculada sobre a suíte final**:
antes de adicionar testes da Fase 3, **linhas 65,2% · funções 70,2%** sobre os 80
testes (a medição da Fase 2 era da suíte de 73). Novos testes: handler de
interações em caminhos de autorização/mutação/falha, alertas de jobs/softban,
minimização do outbox, lock com preservação, `/status` admin vs. comum,
`/help` por disponibilidade, enquete >5. Final: **95/95** unitários/integração e
**6/6 Playwright** (responsivo 320–1920 sem overflow, teclado com skip-link
funcional, grupos do Setup, reduced-motion no teste principal).

Precisão da ferramenta de cobertura validada com fixture conhecida
(`dist/__covfix__.js` temporário: 4/6 linhas — ramo executado coberto, ramo
não-executado descoberto, funções 2/2; fixture removido). Limitações mantidas:
sem branches no V8 cru; medição sobre `dist/` (sem source maps).

### Isolamento de testes (V4-F1-09)### Fase 4 — validação final

Suíte da Fase 4: **103/103** unitários/integração (95 + 8 da Fase 4: operador,
conflito de lock, setmodulo, embed/ping/8ball/slowmode, Studio multi-guild,
migração 7) + **6/6 Playwright**. Cobertura re-medida sobre os 95 testes da
Fase 3 (65,2%/70,2%) e final sobre os 103: **linhas 80,2% · funções 77,5%**
(denominadores crescem com código novo; o handler de interações subiu de
32% para 58,7% de linhas já na Fase 3). Instalação limpa do pacote extraído:
103/103 + demo HTTP 200. CI remota/integração real: não executadas (pendentes
de autorização) — resultados locais não são apresentados como CI verde.

### Isolamento de testes (V4-F1-09)

Executado: cada arquivo isoladamente (11 arquivos, todos verdes), suíte completa
em **ordem reversa** explícita de arquivos (65→73 testes verdes conforme a fase) e
subconjunto embaralhado — sem falhas. Fontes de poluição conhecidas e tratadas:
cache de módulos injetados (harness limpa no `finally`), singleton de lifecycle
(reset nos testes que o acionam), processos separados do `data-cli` (cobertura
não interfere). Nenhuma alteração de harness foi necessária nesta rodada.

### Benchmarks

Ver `BENCHMARK_REPORT.md` (metodologia completa): cargas 100–5000 estáveis,
outbox feliz ≈0,009 ms/op e append+fsync ≈0,038 ms/op só no fall-back, Studio
sem degradação 20→2000 registros, fila simulada 500 jobs 58,9 ms (Fase 2) e
63,3 ms de mediana com 5 repetições na Fase 4 (vs. 56,9 ms histórico único,
sem dispersão registrada) — **não conclusivo como regressão; custo absoluto
trivial** (≈0,0128 ms/job).

---

## GOV-SIONIX-010 — QA Engine

Nova infraestrutura **somente de teste** (`qa-engine/`, skill
`.agents/skills/sionixbot-qa/`): simulador determinístico de duas guilds com
intents/hierarquia/overwrites/falhas injetáveis, relógio virtual, preflight de
segurança (offline por padrão) e runner com vereditos honestos
(PASS/FAIL/SKIPPED/BLOCKED/NOT_RUN). Suíte: **119/119** (107 anteriores + 12 do
engine, incluindo contrato dos 39 comandos vs. limites da API e a matriz
completa de 50 cenários classificados — 11 executados PASS, 39 NOT_RUN
honestos). Baseline de performance pré-engine registrada e re-medida após,
sem regressão (código de produção intocado). Detalhes em
`QA_ENGINE_REPORT.md`, `DISCORD_AUTOMATION_REPORT.md` e `SIMULATION_REPORT.md`.

---

## GOV-SIONIX-011 — QA Engine consolidado

Suíte final: **138/138** unitários/integração (incl. contrato REST/Gateway
offline, segurança do engine e testes avançados de produto) + **8/8 Playwright**.
Cobertura final sobre esta suíte: **linhas 81,7% (3536/4328) · funções 78,4%
(389/496)** (branches não produzidos pela ferramenta V8 crua). CI remota do
commit `be8b8e9`: verde nos eventos push (49051972071) e PR (49051977200).
Detalhes em `QA_ENGINE_REPORT.md`, `DISCORD_AUTOMATION_REPORT.md`,
`SIMULATION_REPORT.md` e `BENCHMARK_REPORT.md`.


---

## GOV-SIONIX-013 — Compatibilidade, DATA_DIR, Doctor e distribuição

Suíte final: **206 testes** — verde no host (26.13.1), em containers
22.18.0/22.24.0/24.0.0/24.24.0 sobre o código final (205 pass + 1 skip
justificado de permissão sob root, 0 cancelled; PASS do teste de permissão
sob uid 1000), e **suíte completa também em namespace sem rede**.
Matriz de compatibilidade detalhada em `NODE_COMPATIBILITY_REPORT.md`
(comportamentos provados por probe: binding de undefined no 24.0.0,
`--test-isolation` ausente em toda a 22.x, keepalive de harness).
Cobertura recalculada (V8) após correção do merge entre snapshots de
processos no `coverage-report.js` (dedupe de funções + máximo por span):
**77,4% linhas (4295/5549) · 82,3% funções (437/531)** na suíte final de 206
(GOV-016) — denominador só de arquivos carregados, comparável
longitudinalmente. Segregado GOV-016: arquivos novos 013+014 64,4%/94,0%;
resto (núcleo+ampliados) 80,1%/81,1%. Scripts de isolamento/soak fora do
escopo `dist` (declarado).

**Recálculo GOV-014 final (suíte de 194, pós-correções V4/014C):** total
**77,8% linhas (4276/5498) · 82,3% funções (436/530)**. Segregado: arquivos
novos 013+014 64,5%/94,0%; resto (núcleo+ampliados) 80,5%/81,0%. Doctor
52,5% linhas (ramos de erro restantes); exclusividade (instance-lock) 87,4% linhas (90/103); privacy-plan
86,1%; support 64,0% linhas (137/214) (indicadores comportamentais via spawn).


---

## GOV-SIONIX-014 — exclusividade, Doctor concorrente, Support Report e privacidade sintética

Suíte: **183 testes** no host (165 + 6 single-instance com processos reais +
4 support-report + 8 privacy-erasure). Destaques: escritor vivo bloqueando
o Doctor por lock; SIGKILL liberando exclusividade; restore recusado sob
lock com backup online funcionando; canários de segredo ausentes do Support
Report (stdout/JSON/arquivo); exclusão sintética com isolamento entre
guilds, preservação de terceiros, rollback transacional e reintrodução por
restore demonstrada. Cobertura segregada recalculada ao final da etapa
(ver `GOV-SIONIX-014.md`).


---

## GOV-SIONIX-016 — isolamento, lifecycle e resistência

Suíte final: **202 testes** no host (194 + logger 2 + offline-isolation 6);
containers Node 22.18.0 sobre o código final (2026-12-13): **201 pass + 1 skip justificado** (suíte de 202; o 193+1 era a época de 194 testes)
(chmod sob root), 0 cancelled; **suíte completa também verde em namespace sem
rede** (loopback dos contratos preservado). Cobertura segregada no relatório
de consolidação (total 77,8% linhas · 82,3% funções na suíte de 194; os testes
novos desta onda são comportamentais). Matriz real Discord: NOT_RUN.


**Soak GOV-016C (30 min, netns):** 141.637 jobs concluídos, 0 falhas terminais,
quick_check ok, RSS em platô (~119 MB) — série em `artifacts/gov016-soak30.csv`.

**GOV-SIONIX-017A (local):** suíte final de **256 testes** — host 255 PASS + 1 SKIP
(`age` ausente, NOT_RUN honesto), 0 FAIL/CANCELLED; matriz em containers sem
rede 22.18.0/22.24.0/24.0.0/24.24.0: 250 PASS + 6 SKIP de ambiente nomeados
(ver `GOV016C_FINAL_RESIDUAL_REPORT.md`). Playwright **8/8 em `--network none`**
(com sentinela). Cobertura final: **77,8% linhas (5321/6842) · 83,7% funções
(492/588)**, 84 arquivos carregados de 94 no `dist`; executor-core 93,6%/100%,
retention-core 91,6%/100%. Mapa PE/RP em `PRIVACY_EXECUTOR_QA_REPORT.md`.

**Atualização GOV-SIONIX-017AC (local, pré-commit):** suíte final de **270
testes** — host 269 PASS + 1 SKIP (`age`), containers `--network none`
22.18.0/22.24.0/24.0.0/24.24.0: 258 PASS + 12 SKIP de ambiente nomeados
(2 permissões sob root no núcleo + 5 rootless + 3 gpg + RE-16 gpg + 1 age;
ver `GOV-SIONIX-017AC.md`); uid mapeado 1000:
264 PASS + 6 SKIP, 0 FAIL (skip nomeado do harness rootless). Cobertura
final: **77,9% linhas (5374/6896) · 84,0% funções (497/592)**.

**Complemento de regressão GOV-017B (offline, local):** saúde do Gateway por shard (`src/core/gateway-health.js`, regressão #11626) integrada ao `/status`; Gateway falso local reproduz #11640 (destroy pendente no handshake) e valida a race de shutdown existente — `test/shutdown-fake-gateway.test.js`. Suíte: **282 testes** (281 PASS + 1 SKIP `age`); Node **24.17.0** validado em container (270 PASS + 12 SKIP de ambiente, 0 FAIL); cobertura **78,1% linhas (5453/6979) · 84,2% funções (505/600)**. Detalhes: `GOV-SIONIX-017B-REGRESSION.md`.

**Fechamento de regressão GOV-017B (local):** suíte de **289 testes** (288 PASS + 1 SKIP `age` no host; Node 24.17.0 em container: 277 PASS + 12 SKIP, 0 FAIL). Saúde por shard reutilizada em `/status`, `/ping`, `/botinfo` e no gate do Studio; shutdown com cancelamento forçado provado contra Gateway falso local. Cobertura **78,4% linhas (5523/7049) · 83,8% funções (514/613)**. Detalhes e correções em `GOV-SIONIX-017B-REGRESSION.md` (seção de fechamento).

**Remediação GOV-017B (local):** achados F-01…F-10 da auditoria independente corrigidos — cancelamento forçado verificado do Gateway, orçamento global único de shutdown, saúde por níveis com gate estrito do Studio. Suíte **294 testes** (host 293 PASS + 1 SKIP; 24.17.0/22.18.0 em containers sem rede verdes), cobertura **78,0% (5604/7188) · 84,2% (528/627)**. Detalhes em `GOV-SIONIX-017B-REGRESSION.md`.

**CI da remediação (01ec28c):** verde em 24.0.0/26.13.1; leg 22.18.0 vermelho por cancelamento de 1 teste (timers `unref` no lifecycle esvaziavam o event loop durante o shutdown — causa raiz em `GOV-SIONIX-017B-REGRESSION.md`). Correção mínima aplicada localmente e revalidada (22.18.0: 282 PASS, 0 cancelled); publicação do delta sujeita a reauditoria focada.
