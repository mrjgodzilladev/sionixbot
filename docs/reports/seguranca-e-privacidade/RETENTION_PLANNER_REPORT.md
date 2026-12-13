# RETENTION_PLANNER_REPORT — GOV-SIONIX-017A (Onda 4, §§22–24)

> **Somente leitura. Retenção automática desabilitada.** Nenhuma expulsão
> foi implementada; nenhuma flag/variável ativa aplicação (SB-RET-001).
> F1-RET-02 permanece **parcialmente atendido**: diretriz aprovada +
> planejador executável; falta procedimento autorizado de manutenção
> efetiva (fora desta etapa).

Código: `src/core/retention-plan.js` + `src/retention-plan.js`
(`npm run retention:plan`). Leitura via URI `immutable=1` com fingerprint
antes/depois; WAL com conteúdo ou `-shm` presente → `INCONCLUSIVE` (nunca
abre em modo de escrita); sem lock de escrita, sem cron, sem serviço — zero
impacto residente (sob demanda, como o Doctor).

## Política aplicada (preservada de GOV-008/F1-RET-02)

| Categoria | Diretriz | Tratamento no planejador |
| --- | --- | --- |
| Jobs terminais sem pendências | 90 dias | elegível potencial se `due_at` < corte estrito (exatamente no corte = dentro do prazo) |
| Tickets fechados | 12 meses (calendário) | elegível potencial por `closed_at` |
| `stats_mod` | 24 meses, `op_id` preservado | elegível só sem `op_id`; com `op_id` → revisão (dependência de idempotência) |
| Warns | permanência + 12m após saída | **sempre revisão** (sem evidência de saída; nenhum rastreamento novo criado) |
| Sugestões/enquetes encerradas | 12 meses | proxy por idade de criação (**sem** marcador de encerramento no schema — declarado na nota; revisão humana antes de qualquer manutenção) |
| Sorteios encerrados + entradas | 12 meses | elegível potencial se `ended=1` e `ends_at` vencido; nota traz contagem de entradas associadas; em curso = bloqueado |
| Painéis órfãos | revisão manual | sempre revisão (órfão exige o Discord) |
| Transcrições | desabilitadas | nada a classificar |

Exceções nunca elegíveis: tickets abertos; jobs pending/running (incl.
lease futuro); pendências de outbox (contadas como bloqueadas); registros
de replay; estado incerto; datas ausentes/futuras (`unknownAge`); warns sem
saída comprovada. Tempos: meses de calendário UTC com clamp de dia
(31/jan→28/fev), bissextos verificados; 90 dias = janela estrita em ms.
Relógio determinístico via `--now` (testes) — sem listas de usuários ou
conteúdo no relatório (RP-23).

## Evidência (RP-01…24 em `test/retention-plan.test.js`)

Banco vazio zerado; fronteiras 90d/12m/24m e clamp/leap/unitários de
calendário; `op_id`→revisão; warns antigos→revisão; tickets abertos
bloqueados; outbox pendente bloqueada; datas inválidas/futuras→desconhecida;
schema legado sem `jobs`→plano com nota (sem crash); WAL ativo→
`INCONCLUSIVE` e, limpo, `COMPLETED`; CLI recusa `apply/--apply/--force/
--execute/--purge` e ambiente `*_APPLY=1`; hash do banco e da outbox
byte-idênticos após planejar (`--out` wx); `--now` inválido recusado.

## Capacidade de armazenamento (§23, valores reconfirmados no código)

Limites estruturais reais: banco **256 MiB** (`max_page_count` + recusa na
abertura), `journal_size_limit` 8 MiB (**não** é teto absoluto do WAL),
**5.000** jobs pending/running no total, **500** por guild, **5.000**
participações por sorteio, configurações ≤ **32 KiB**/guild. O relatório
inclui retrato de capacidade reutilizando `capacityReport` com alerta
informativo (≥80% ATENÇÃO, ≥95% CRÍTICO sobre 256 MiB) — sem limpeza
automática e sem elevação silenciosa de teto.

**Série do soak GOV-016C** (`artifacts/gov016-soak30.csv`): banco de
172.032 B → 26.681.344 B em 1.801 s (+25,3 MiB para 141.417 jobs concluídos
≈ 187 B/job concluído, workload misto com retenção de linhas terminais por
desenho). Leitura proporcional: a 90 dias de diretriz, o grosso desse
crescimento (linhas terminais antigas) seria classificável como elegível
potencial — sem extrapolar como previsão (taxa de produção real de uma
instalação difere do churn sintético; ver `GOV016C_FINAL_RESIDUAL_REPORT.md`
para proveniência e métricas ausentes).
