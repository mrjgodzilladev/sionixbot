# PERFORMANCE_AND_RESISTANCE_REPORT — GOV-016 Onda 6 (sintético, sem promessas universais)

Ambiente: host do mantenedor (Linux x86_64, Node v26.13.1) + container Node 22.18.0 para o soak. Sem Discord real: cargas são operações SQLite/API **simuladas** — throughput de SQL **não** é taxa de requisições ao Discord.

## Perfis (`scripts/benchmark-profiles.js`, stores temporários)

| Perfil | Escrita warns | Ciclo job p50 | `capacityReport` | DB lógico | RSS (amostra retida pelo script) | Heap |
| --- | --- | --- | --- | --- | --- | --- |
| Pequeno (1/100/50) | ≈47,9 mil/s | 0,030 ms | 0,27 ms | 176 KiB | 52,1 MB | 4,6 MB |
| Médio (5/1k/250) | ≈50,6 mil/s | 0,030 ms | 0,23 ms | 292 KiB | 62,9 MB | 4,6 MB |
| Grande (20/10k/1k) | ≈47,8 mil/s | 0,028 ms | 0,20 ms | 1.316 KiB | 88,5 MB | 5,4 MB |
| Estresse (100/100k/5k) | ≈46,1 mil/s | 0,028 ms | 1,7 ms | 11.292 KiB | 153,5 MB | 7,9 MB |

Leitura: throughput de escrita estável (~46–51 mil/s) e ciclo de job ~0,03 ms **não degradam** com o perfil; o RSS do perfil Estresse inclui amostras retidas pelo próprio script de medição (heap de trabalho ≈7,9 MB) — não é consumo de uma instalação real equivalente. Tetos do produto respeitados nos ensaios (jobs pendentes com drenagem quando o perfil excede os limites).

## Resistência (Nível B executado: 5 minutos em container **sem rede**)

Soak com churn realista (enqueue+claim+settle contínuos, 5 guilds sintéticas):

- **5 min / 2.995 jobs concluídos**, RSS 62,6 → 75,7 MB nas primeiras amostras e **platô ~75 MB** (sem crescimento monotônico), heap 4,4–6,0 MB oscilando (GC), handles estáveis (2).
- Sem erros, sem vazamento observável na janela; fila não acumulou além do churn planejado do harness.
- **Não executado:** Nível C (30–60 min) e D (6h–7d) — protocolos registrados como futuros; nenhuma ausência de vazamento é alegada além da janela medida.

## Referências comparáveis (mesma metodologia dos ciclos anteriores)

| Métrica | GOV-013C | GOV-016 (final) |
| --- | --- | --- |
| Startup do núcleo (mediana) | 3,74 ms | 3,66 ms |
| Fila simulada 500 jobs | 60,0 ms | 64,5 ms |
| RSS inicial | ≈69,9 MB | ≈69,4 MB |
| Doctor / Support / Planner / Lock | 37 / 75 / 1,3 / 0,1 ms | ≈37 / ≈75 / ≈1,3 / ≈0,1 ms (re-medidos) |

Variações dentro da dispersão entre rodadas — nenhuma regressão atribuível; nenhuma proteção foi removida por performance.

## Capacidade (palavras exatas permitidas)

- **Sintética comprovada:** núcleo SQLite/jobs estável nos perfis acima por minutos; milhares de jobs pendentes com lease/retry sem perda.
- **Não comprovada:** taxa real de eventos do Discord, comunidades de 100 mil membros reais, rate limits reais sob carga — o harness representa membros como linhas, não como presença/eventos reais. Não extrapole linearmente.
- **Limites que mandam:** teto de banco 256 MiB (recusa honesta), caps de jobs por guild/total do produto, cache de membros limitado por desenho (200), backpressure natural do gateway/REST simulados.
