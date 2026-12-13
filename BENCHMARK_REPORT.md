# BENCHMARK_REPORT — Fase 2 (Onda 6)

Ambiente: Node v26.13.1 · linux x64 · 16 CPUs · máquina do mantenedor (mesma da baseline quando indicado).
Metodologia: scripts existentes (`scripts/benchmark.js`, `scripts/benchmark-studio.js`) + novo
`scripts/benchmark-phase2.js` (cargas sintéticas 100/500/1000/5000 em bancos temporários descartáveis).
Repetições: benchmark.js 3 execuções (medianas abaixo); studio 2 execuções completas (3 reps/tamanho cada
internas ao script); phase2-load 3 execuções (medianas das medianas). Nenhuma requisição ao Discord real.

> Comparabilidade: os números de referência da Fase 0/V1 (`docs/IMPLEMENTATION-STATUS.md`: inicialização
> 2,492 ms; leitura p95 0,023 ms; núcleo 500 tarefas 56,912 ms; RSS final 71.774.208 B; heap final
> 4.290.064 B) foram medidos em código anterior (pré-Fase 1) no mesmo ambiente. Diferenças abaixo incluem
> o custo das correções de segurança das Fases 1–2 e variância de máquina — não são prova isolada de
> regressão onde indicado.

## Benchmark principal (`scripts/benchmark.js`, mediana de 3)

| Métrica | Fase 0/V1 (registrado) | Fase 2 (atual) | Leitura |
| --- | --- | --- | --- |
| Inicialização (script start → store criado) | 2,492 ms | 3,07 ms | +0,58 ms: inclui requires do processo + migrações até v6 + estampa `application_id`. Ordem de grandeza igual. |
| Leitura SQLite (`getWarns`) | p95 0,023 ms | mediana 0,017 ms · p95 0,028 ms | equivalente |
| Escrita SQLite (`setAfk`) | — | mediana 0,013 ms · p95 0,018 ms | barato (transação curta WAL) |
| Política de autorização (`canCloseTicket`) | — | mediana ≈0,00004 ms (20k amostras) | função pura, custo desprezível |
| Fila simulada 500 jobs (runner direto) | 56,912 ms | 58,9 ms | +3,5% — dentro da variância entre execuções (56,5–60,4 ms) |
| Loop operacional 500 jobs/run | — (pausas SB-13 já existiam) | ≈672 ms | dominado pelas pausas projetadas de lote (25 ms × ~25 lotes ≈ 625 ms), não por CPU |
| CPU ociosa (2,5 s, loop parado) | ~0,098% (registrado) | ≈2,0 ms user/2,5 s ≈ 0,08% | equivalente |
| RSS durante fila (gc forçado) | 71,8 MB final | ≈72,6 MB estável (0–500 jobs) | sem crescimento na fila |

## Cargas progressivas (`scripts/benchmark-phase2.js`, mediana de 3 execuções)

Inicialização de store em memória (20 amostras/execução): p50 ≈ 0,83 ms · p95 ≈ 1,5 ms.

| Carga | Escrita warn p50/p95/p99 (ms) | Lote total | Leitura p50 | Ticket create p50 | Job claim+settle p50/p95 | `capacityReport` p50 | Backup | Restore | DB | WAL | Lag máx. do loop |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 100 | 0,020/0,024/0,053 | 2,1 ms | 0,022 | 0,031 | 0,097/0,125 | 0,118 | 2,5 ms | 1,3 ms | 176 KiB | ≈4,0 MiB | 0 ms* |
| 500 | 0,019/0,030/0,061 | 10,7 ms | 0,021 | 0,025 | 0,089/0,138 | 0,110 | 2,1 ms | 1,6 ms | 284 KiB | ≈4,0 MiB | 0 ms* |
| 1.000 | 0,017/0,026/0,054 | 19,9 ms | 0,020 | 0,025 | 0,082/0,119 | 0,113 | 2,2 ms | 2,1 ms | 348 KiB | ≈4,0 MiB | 0 ms* |
| 5.000 | 0,017/0,028/0,049 | 98,2 ms | 0,019 | 0,025 | 0,079/0,135 | 0,115 | 25,5 ms | 3,0 ms | 884 KiB | ≈4,0 MiB | 0 ms* |

\* Amostragem de lag por timer de 5 ms com resolução de 1 ms (Date.now): indica apenas que não houve
bloqueio bloqueante observável superior a poucos ms durante as escritas síncronas curtas; não é prova
de ausência de jank menor. RSS do processo cresce entre cargas na mesma execução (103→169 MB) por
retenção de amostras/buffers do próprio script entre cargas — heapUsed permanece ≈18–25 MB; não é
evidência de vazamento do produto (stores fechados a cada carga).

Observações:
- Latências por operação **estáveis** entre 100→5000 (sem degradação por índice/tamanho nestas faixas).
- WAL observado ≈4,0 MiB constante: checkpoint automático do SQLite abaixo do `journal_size_limit` de 8 MiB.
- `capacityReport` ≈0,11 ms mesmo com 5.000+ linhas (contagens por tabela com índices existentes).
- Backup do maior banco (884 KiB) ≈25 ms; restore ≈3 ms.

## Outbox de auditoria (custo novo das Fases 1–2)

| Caminho | p50 | p95 | p99 | Quando paga |
| --- | --- | --- | --- | --- |
| Gravação direta no SQLite (`recordModerationAudit` ok) | 0,009 ms | 0,014 ms | 0,023 ms | toda ação de moderação (1 insert indexado) |
| Append + `fsync` em fall-back | 0,038 ms | 0,117 ms | — | **somente** quando o SQLite falha (100 appends ≈ 5,9 ms no total) |

Custo de segurança aceito e justificado: o `fsync` existe apenas no caminho degradado; o caminho feliz
não paga durabilidade extra além do WAL já configurado.

## Studio HTTP (`scripts/benchmark-studio.js`, 2 execuções × 3 tamanhos × 3 reps)

| Registros/tabela | HTTP p50 | HTTP p95 | SQLite | CPU ociosa/500 ms | CPU ativa (100 req) |
| --- | --- | --- | --- | --- | --- |
| 20 | 0,27–0,33 ms | 0,47–0,92 ms | 160 KiB | 164–375 µs | 35–51 ms |
| 200 | 0,21–0,28 ms | 0,38–0,72 ms | 232 KiB | 101–448 µs | 28–44 ms |
| 2.000 | 0,25 ms | 0,42–0,54 ms | 972 KiB | 88 µs–5,6 ms† | 24–44 ms |

† Um outlier de CPU ociosa (5,6 ms) numa repetição, compatível com GC/aquecimento.
Assets: `studio.js` gzip 4.863 B · `studio.css` gzip 1.797 B. Latência HTTP **não degrada** com
20→2.000 registros/tabela nestas rotas (overview/moderação paginadas).

## Adendo Fase 4 — 5 repetições e estabilidade

`benchmark.js` ×5 (mesmo ambiente): inicialização mediana **3,45 ms**
(faixa 3,41–3,64) · fila simulada 500 jobs mediana **63,3 ms** (faixa
62,0–69,5) · leitura mediana 0,017 ms · escrita 0,014 ms · CPU ociosa
≈1,9 ms/2,5 s · loop operacional ≈675 ms (pausas SB-13 projetadas).
O valor histórico único de 56,912 ms (Fase 0/V1, sem dispersão registrada)
não permite concluir regressão nem a sua ausência: a faixa da Fase 4
(62,0–69,5 ms) mal toca a da Fase 2 (56,5–60,4 ms), sem re-medição da baseline
antiga na mesma sessão. O delta absoluto é (63,3−56,912)/500 ≈ **0,0128 ms/job**
— trivial em custo absoluto, possivelmente ligado ao código adicional de
segurança (claim com leitura de leases, outcomes nomeados). Conclusão honesta:
**não conclusivo quanto à regressão; custo absoluto desprezível**.
Inicialização +~1 ms vs. registro antigo inclui migrações até v7.

Estabilidade (`scripts/stability-phase4.js`): 6.000 jobs sintéticos pelo loop
real com reinício do loop no meio; **timers ativos voltaram a 0** após cada
`stop()`, heap +0,81 MiB após a primeira leva e **+0,10 MiB após GC** na
segunda (sem vazamento observável), RSS 51→71 MB (retenção de alocador do
Node entre cargas, heap estável). Nenhum escalonamento real ao Discord é
inferido destes adaptadores.

## Conclusão da onda

Nenhuma regressão de desempenho material detectada dentro da variância de medição. Custos novos
justificados pela segurança: índice único de ticket aberto e `op_id` (inclusos nas medições acima,
sem efeito observável nas faixas testadas), `fsync` apenas no fall-back de auditoria, replay de outbox
somente em boot/retry/falha. Inicialização +0,6 ms vs. registro antigo é o maior desvio absoluto e é
inespecífico (código/migrações adicionais), sem impacto operacional.

---

## Adendo Fase 3 (re-medição, execução única)

Ambiente idêntico (Node v26.13.1, linux x64, 16 CPUs). Execução única pós-Fase 3,
para comparação de ordem de grandeza com as medianas acima (variância entre
execuções se aplica):

- `benchmark.js`: inicialização 3,63 ms · fila simulada 500 jobs 61,9 ms ·
  leitura mediana 0,018 ms · escrita mediana 0,014 ms · CPU ociosa 1,43 ms/2,5 s ·
  loop operacional 674,7 ms (pausas SB-13 projetadas).
- `benchmark-phase2.js`: escrita p50 estável 0,018–0,026 ms (100→5000),
  claim+settle p50 0,079–0,100 ms, backup 2,4–4,3 ms (restore 1,6–3,5 ms) nos
  bancos sintéticos, outbox SQLite p50 0,010 ms / append+fsync p50 0,045 ms,
  inicialização em memória p50 0,88 ms.

Nenhuma regressão material atribuível à Fase 3 (mudanças são de mensagens,
diagnósticos por contagem e CSS/JS do Studio, fora dos caminhos quentes medidos).
Cobertura re-medida sobre a suíte de 80 testes (pré-testes da Fase 3):
**linhas 65,2% · funções 70,2%** — ver `QA_REPORT.md` para a medição final.

## Adendo GOV-SIONIX-010 — baseline pré/pós QA Engine

O engine vive em `qa-engine/` + `test/` (código de teste, fora do bundle de
produção): nenhum caminho quente do produto mudou. Medições comparáveis:

| Métrica (mediana de 3) | Pré-engine | Pós-engine |
| --- | --- | --- |
| Startup (`benchmark.js`) | 3,57 ms | 3,49 ms |
| Fila simulada 500 jobs | 62,24 ms (61,3–71,3) | 64,96 ms |
| Leitura SQLite mediana | 0,0173 ms | 0,0172 ms |
| CPU ociosa | 2,1 ms/2,5 s | 1,83 ms/2,5 s |
| RSS inicial | ≈69,9 MB | equivalente (pacote idêntico de produção) |

Δ dentro da variância entre execuções; nenhuma regressão atribuível (o código
de produção não foi tocado nesta etapa). Métricas do usuário Recicle
(82,13 MB reportados pelo bot vs. RSS real de processo, banco 88 KB,
37 comandos, hospedagem 6,3% de 1.000 MB) são relatos de ambiente real —
não benchmarks controlados: neste ambiente, RSS ocioso ≈70 MB, banco novo
≈184 KiB lógicos (176–184 KiB conforme páginas) e 39 comandos registrados.


---

## GOV-SIONIX-013 — Comparativo pós-mudanças (3 reps, mediana)

| Métrica | GOV-011 (antes) | GOV-013 (depois) | Leitura |
| --- | --- | --- | --- |
| Inicialização do núcleo | 3,54 ms | 3,58 ms | equivalente (ruído) |
| Fila simulada 500 jobs | 65,08 ms | 63,4 ms | equivalente |
| Leitura SQLite mediana | 0,0173 ms | 0,0171 ms | equivalente |
| RSS inicial | ≈69,7 MB | ≈69,6 MB | equivalente |
| Doctor (novo, sob demanda) | — | ≈30 ms | ferramenta offline, sem custo residente |

Pacote de produção: 103 payloads / 106.454 bytes (vs. candidato dev
159 arq. / 186.983 bytes). Nenhuma regressão atribuível; metas de memória
seguem referência aspiracional, não garantia.


---

## Adendo GOV-SIONIX-014 — custo das novas proteções

| Medição | Valor (mediana) |
| --- | --- |
| Aquisição+liberação do lock | ≈0,10 ms |
| Doctor (processo) | ≈37 ms |
| Support Report (inclui Doctor subprocesso) | ≈75 ms |
| Startup do núcleo (3 reps) | 3,66 ms |
| Fila 500 jobs | 64,5 ms |
| RSS inicial | ≈69,4 MB |

Nenhum serviço residente novo; lock é bloqueio do kernel mantido pela
conexão já existente do processo. Equivalentes às referências anteriores.


---

## Adendo GOV-SIONIX-016 — finais (mediana de 3, metodologia idêntica)

Startup do núcleo 3,66 ms · fila simulada 500 jobs 64,5 ms · RSS inicial
≈69,4 MB · Doctor ≈37 ms · Support Report ≈75 ms · Privacy Planner ≈1,3 ms ·
lock acquire+release ≈0,1 ms. Perfis e soak de 5 min em pacote separado
(`PERFORMANCE_AND_RESISTANCE_REPORT.md`): sem crescimento monotônico
observado na janela; nenhuma proteção removida por performance.


**Soak 30 min (GOV-016C):** RSS 83,2 → 118,9 MB (platô após warm-up), heap
19,9 → 22,4 MB, 141.637 jobs, 0 falhas terminais. Detalhes e série temporal em
`PERFORMANCE_AND_RESISTANCE_REPORT.md` / `artifacts/gov016-soak30.csv`.

**Benchmarks GOV-017A (privacidade, fixtures sintéticas, `scripts/benchmark-privacy.js`):**
planejamento de exclusão mediana 4,25 ms (200 registros do titular) / 83,64 ms (20 mil) /
430,01 ms (100 mil); aplicação sintética 3,8 / 115,25 / 608,69 ms (3 reps cada);
retention-plan 1,32 / 21,24 / 89,85 ms (5 reps). Medidos sobre o código final
GOV-017AC (após ALTA-A1/A2/B1 e V4-017A-01). Tempos de fixture local —
não são metas nem previsão de latência em produção; validações não foram
enfraquecidas para melhorar tempos. Detalhes em
`PRIVACY_EXECUTOR_QA_REPORT.md`.
