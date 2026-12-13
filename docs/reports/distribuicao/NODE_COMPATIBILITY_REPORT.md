# NODE_COMPATIBILITY_REPORT — GOV-SIONIX-013 (Etapa D)

## Política de versões (decidida a partir de ensaio, não de preferência)

| Linha | Suportada | Piso validado | Recomendada | Fora |
| --- | --- | --- | --- | --- |
| 22 (Jod, Maintenance LTS até 2027-04) | ✅ | **22.18.0** | — | <22.18.0 |
| 24 (Krypton, Maintenance LTS até 2028-04) | ✅ | **24.0.0** | — | 25.x (nunca LTS; sem ensaio) |
| 26 (Lithium, Active LTS até 2029-04) | ✅ | **26.13.1** | ✅ 26.13.1 (dev/CI) | 27+ (futuro, não testado) |

`engines`: `>=22.18.0 <23 || >=24.0.0 <25 || >=26.13.1 <27` (faixas explícitas
por major — V4-R01: nada de admitir ímpares por acidente). Sem `--engine-strict`
o npm só avisa; o Doctor (check 1) recusa ambientes fora da política com
mensagem acionável, e com `--engine-strict` o npm falha com `EBADENGINE`
(comprovado no Node 25.9 em container).

## O que muda entre linhas (comportamento, não só nome)

- **Classe:** 22/24 exportam `DatabaseSync`; 26 exporta `Database`
  (`DatabaseSync` virou alias). Adaptador central `src/core/sqlite-adapter.js`
  resolve `Database ?? DatabaseSync` e falha claro se nenhum/backup ausente.
- **Estabilidade:** `node:sqlite` sem flag desde 22.13/23.4; estabilidade
  1.2 (Release Candidate) nas docs 24–26. Na linha 22, um
  `ExperimentalWarning` vai para stderr (esperado, não é erro).
- **`timeout` option:** existe desde 22.16/24.0 — é o que fixa o piso 22.18
  (22.13–22.17 aceitariam o import, mas não a opção usada em `store.js`).
- **Binding de `undefined` (achado em ensaio):** 24.0.0 rejeita
  (`ERR_INVALID_ARG_TYPE`); 26 tratava como NULL. `registerRolePanel`
  normaliza `approval ?? null`. Suíte completa no 24.0.0 foi a rede de detecção.
- **Backup:** `sqlite.backup()` presente e funcional em 22.18/24.0/26 (probe).
- **Tipos/PRAGMAs:** inteiros retornam `number`, textos/NULL preservados,
  `changes` e transações (`BEGIN IMMEDIATE`/`COMMIT`/`ROLLBACK`) idênticos
  (probe comportamental nas 3 linhas).
- **Read-only de arquivo ausente:** erro `unable to open database file` e
  **não cria** o arquivo (base do Doctor V4-R05).

## Matriz executada (containers podman, cópia limpa da árvore GOV-013)

| Node | Instalação | Build | Testes (163→165) | Migração | Backup | Runtime offline | Resultado |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 22.18.0 | PASS (`npm ci`) | PASS | **162 pass + 1 skip*** (163) | PASS (suíte) | PASS | PASS (doctor nos testes) | **PASS** |
| 22.24.0 | PASS | PASS | 138/138 na rodada pré-DATA_DIR; **164 pass + 1 skip*** na rerodada do V4 sobre a árvore final (165) | PASS | PASS | PASS | **PASS** |
| 24.0.0 | PASS | PASS | **162 pass + 1 skip*** (163) | PASS | PASS | PASS | **PASS** |
| 24.24.0 | PASS | PASS | 138/138 idem; **164+1** na rerodada V4 (165) | PASS | PASS | PASS | **PASS** |
| 25.9.0 | FAIL por política (`EBADENGINE` com strict; asserts recusam index/register/data-cli) | — | — | — | — | Doctor ERRO ambiente | **FAIL esperado** |
| 22.17.0 | FAIL por política (assert no index antes de DB/token) | — | — | — | — | Doctor ERRO ambiente | **FAIL esperado** |
| 26.13.1 (host) | PASS | PASS | **165/165** | PASS | PASS | PASS | **PASS** |
| 26.15.0 (Alpine) | PASS (GOV-012) | PASS | smoke completo | PASS | PASS | PASS | **PASS** (suíte integral não rodada no Alpine) |

\* skip único nos containers = teste de permissão `0500` do Doctor sob **root**
(o root ignora bits e `access(W_OK)` passa legitimamente — comportamento
correto, não falha do produto). Cancelled: **0** em todas as combinações.

## Achados de harness (não são defeitos do produto, mas mordem a matriz)

- `--test-isolation=none` **não existe em nenhuma 22.x** (sondado 22.18/22.24):
  o script de teste virou `scripts/run-tests.js` (flag só no 24+).
- Com isolamento por processo (22), 22 testes foram **cancelados** aguardando
  timers `unref()` do drain/scheduler (corretos em produção). Correção só nos
  testes: keepalive ref’ado por arquivo (`after()` limpa). Resultado: 0 cancelados.
- `ExperimentalWarning: SQLite is an experimental feature` na linha 22 —
  documentado; nenhum código depende de removê-lo.

## CI local preparada (`.github/workflows/ci.yml`, não publicada)

Matriz `['22.18.0', '24.0.0', '26.13.1']` (pisos exatos), `fail-fast: false`;
Playwright concentrado em 26.13.1 (custo ×3 sem sinal proporcional);
`npm audit` só na referência. **CI remota do código novo: NOT_RUN** até push
autorizado — nada aqui declara o contrário.

## Risco residual de patches intermediários (registrado pelo V4)

Os ensaios cobriram pisos exatos (22.18.0/24.0.0/26.13.1) e patches atuais
(22.24.0/24.24.0/26.15.0 smoke). Patches intermediários (ex.: 22.19–22.23,
24.1–24.23) **não** foram executados individualmente: a faixa admitida apoia-se
em as APIs usadas (`timeout`, `backup`, binding pós-normalização) existirem
desde os pisos validados e serem estáveis dentro de cada major LTS. A CI
proposta testa os pisos exatos a cada mudança — divergência futura de
comportamento em patch intermediário seria detectada como regressão de piso
somente se reproduzida nele; por isso os pisos, e não os tetos, são a
promessa. `ExperimentalWarning` de SQLite na linha 22 é esperado.
