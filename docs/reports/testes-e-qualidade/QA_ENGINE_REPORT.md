# QA_ENGINE_REPORT — GOV-SIONIX-010

Infraestrutura: `qa-engine/` (código de teste, fora do bundle de produção) +
skill compartilhada `.agents/skills/sionixbot-qa/`. Nenhuma dependência nova;
nenhum código de produção alterado nesta etapa.

## Componentes

| Módulo | Papel |
| --- | --- |
| `qa-engine/preflight.js` | Portão de segurança: modo offline por padrão; modo real exige `QA_AUTHORIZED=1` + allowlist + identidade da aplicação; recusa Administrator-como-atalho, token em modo offline e data dir fora de temp |
| `qa-engine/simulator.js` | Discord sintético determinístico: guilds/cargos/membros/canais, hierarquia, overwrites, intents (conteúdo vazio sem MessageContent, presença null sem GuildPresences), ack de interação em 3 s, falhas/latências injetáveis por alvo |
| `qa-engine/fixtures.js` | Mundo de duas guilds (A funcional/B isolamento) com cargos/canais/utilizadores sintéticos e fetchers no formato consumido pelo produto |
| `qa-engine/clock.js` | Relógio virtual (`advance` dispara timers vencidos em ordem) |
| `qa-engine/cleanup.js` | Limpeza só de recursos marcados `qaCreated`; dry-run por padrão |
| `qa-engine/runner.js` | Executa cenários e emite vereditos honestos PASS/FAIL/SKIPPED/BLOCKED/NOT_RUN + relatório JSON `0600` |
| `qa-engine/scenarios.js` | Classificação INT-01…50 + 11 executores sintéticos sobre seams reais do produto (store, auditoria/outbox, lock_state, jobs/lease, simulador) |

## Execução de evidência (standalone)

`node -e` com `allIntScenarios()` + `createScenarioContext()` →
`artifacts/qa-engine-report.json` (local, gitignored):

- **PASS: 10 executores INT sintéticos** (INT-23 lock, INT-26 hierarquia via `podePunir`, INT-29 revogação via `revalidarAcao`, INT-33 settings/409, INT-34 unicidade+isolamento, INT-38 warns, INT-39 jobs, INT-43 lease, INT-46 AutoMod real c/ falha injetada, INT-49 outbox→replay) + 2 executores do engine (`SYN-ACK`, `SYN-CLEANUP`) fora da numeração INT.
- **NOT_RUN: 40** — inclui INT-03 (boot/intents reais dependem de ambiente; o contrato de conteúdo/presença é o `SYN-INTENTS`).
- Os 40 NOT_RUN incluem sintéticos sem executor dedicado (cobertos pelas suítes
  por fase citadas na matriz) e os 6 reais automatizáveis (INT-01, 02, 04, 05,
  07, 41) aguardando ambiente autorizado. Nenhum PASS real é inferido de mock.

## Testes do próprio engine (`test/qa-engine.test.js`, 12 testes)

Preflight (offline/token real recusa/atalho Administrator/allowlist/identidade),
determinismo do simulador (ids idênticos entre construções), relógio virtual,
contrato dos 39 comandos vs. limites da API (nomes, descrições, opções, choices),
contabilidade PASS/FAIL/SKIPPED/BLOCKED/NOT_RUN do runner, matriz completa
(50 cenários classificados), escrita de evidência `0600`, injeção de falha por alvo.

## Segurança por desenho

- Engine roda **100% offline**: nenhum cliente Discord é importado para executar
  ("discord.js" é usado só para constantes/enums locais).
- Modo real é código de guarda (assertivas), não um executor: não há caminho de
  execução autenticada implementado — só recusas e conferências de identidade.
- Recursos criados pelo simulador são marcados `qaCreated`; cleanup sem
  autorização explícita é dry-run e não muta nada.
- Evidência JSON gravada `0600` em `artifacts/` (fora do Git).

## Limitações

- Latências do simulador usam timers reais (exceto o relógio virtual dos cenários de tempo) — determinismo vale para ids/ordens, não para tempos de parede.

O simulador modela os seams que o produto consome; não é um emulador completo
  do Gateway/REST (rate-limits reais, sharding e eventos raros ficam para a
  matriz real autorizada).
- 10 dos 44 cenários sintéticos têm executores INT no engine (+2 auxiliares SYN); os demais têm
  evidência nas suítes por fase (referenciadas na matriz), não reexecutados
  pelo runner.
