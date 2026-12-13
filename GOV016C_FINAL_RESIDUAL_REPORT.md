# GOV016C_FINAL_RESIDUAL_REPORT — residuais V4-FINAL-01…05 (GOV-017A Onda 5)

Investigação somente-leitura + reexecução proporcional sobre o código
GOV-017A. Nenhuma auditoria geral nova; nenhuma bateria longa repetida.

## V4-FINAL-01 — Matriz Node: origem da divergência 206 × 207 (RESOLVIDO)

**Causa determinada:** no encerramento do GOV-016C, o teste de alias do
classificador entrou na árvore **depois** das execuções em container da
matriz (feitas sobre a suíte intermediária de 206) e **antes** do commit
`61cbc8f` (que já continha 207). Ou seja: descoberta dos containers estava
1 teste atrasada em relação ao commit — resultado intermediário reutilizado
como final no registro da época. Não houve teste condicional nem erro de
descoberta do runner.

**Reconciliação GOV-017A (código final pós-correções, 256 testes; a corrida
intermediária de 251 foi refeita após ALTA-A1/A2/B1 e substituída por estes
números):**

| Ambiente | Descobertos | PASS | FAIL | SKIP | CANCELLED |
| --- | --- | --- | --- | --- | --- |
| Host 26.13.1 (runner oficial) | 256 | 255 | 0 | 1 | 0 |
| Container 22.18.0 `--network none` (root) | 256 | 250 | 0 | 6 | 0 |
| Container 22.24.0 `--network none` (root) | 256 | 250 | 0 | 6 | 0 |
| Container 24.0.0 `--network none` (root) | 256 | 250 | 0 | 6 | 0 |
| Container 24.24.0 `--network none` (root) | 256 | 250 | 0 | 6 | 0 |

Skips de container (slim, root), todos nomeados: permissão sob root ×2
(`doctor check5`, PE-27), `gpg` ausente ×3, `age` ausente ×1. No host os de
permissão PASSam (uid 1000 real) e os de gpg PASSam (ferramenta presente);
resta só o skip `age` NOT_RUN. Execução adicional sob `--user 1000:1000`
rootless mapeado registrou 1 FAIL de ambiente no teste de guarda DATA_DIR
(fixture localizada em `data/` do repositório com 0700 do dono real,
inacessível ao uid mapeado ≠ dono) — artefato de mapeamento rootless, não
do produto: mesmo teste PASSa no host uid 1000 e no container
root-mapeado-ao-dono. Descoberta idêntica (256) em todos os ambientes.

## V4-FINAL-02 — Playwright e isolamento (RESOLVIDO localmente; CI atualizada localmente)

**Antes:** unitários em netns; E2E no host da CI (loopback ≠ sem egress).
**Agora:** suíte Playwright completa executada dentro de container
`--network none` (imagem descartável preparada com rede e commitada
localmente; Chromium de sistema via `CHROMIUM_BIN`), com **sentinela
negativa** no mesmo namespace (`fetch` externo falha) e **positiva**
(demo em loopback responde HTTP 200): **8/8 PASS**. O workflow local
(`.github/workflows/ci.yml`, não publicado) passou a espelhar o desenho:
preparação do Chromium em container com rede → imagem commitada → E2E sem
rede. Superfície analisada: browser só navega para a URL local do demo;
assets são locais do pacote; subprocesso do demo herda o namespace.
Nenhum smoke de produto foi executado em host com egress nesta etapa.

## V4-FINAL-03 — Identidade da outbox (RESOLVIDO nos ambientes suportados)

Implementado vínculo de pertencimento (`src/core/install-identity.js`):
identidade opaca por instalação (`.sionix-install-id`, 0600) + marcador com
seu hash no diretório da outbox efetiva (`.sionix-outbox-owner`), verificado
no boot (runtime) e na aplicação do executor; divergência → `SB-LOCK-004`,
sem mover/apagar/sobrescrever nada.

| Cenário investigado | Resultado |
|---|---|
| Duas instalações, mesma outbox externa (simultâneo) | `SB-LOCK-003` (guarda) — PASS |
| Reuso sequencial (B após A parar) | `SB-LOCK-004` (identidade) — PASS (teste atualizado) |
| Mesma instalação reinicia com outbox própria | `BOOT_OK` — PASS |
| Outbox padrão de A como externa de B | marcador de A diverge → `SB-LOCK-004` (mesma via; A cria marcador no próprio DATA_DIR desde o 1º boot novo) |
| Alias/symlink de caminho | realpath já colapsava p/ o mesmo inode; identidade reforça |
| Hardlink da outbox | mesmo inode ⇒ mesmo arquivo/marcador (domínio único); hardlink do **banco** segue proibido/documentado (sidecars divergem) |
| Substituição do marcador por quem escreve no diretório | **limite declarado**: hash não-autenticado prova pertencimento acidental, não resiste a adversário com escrita (ele pode criar instalação própria legítima) — fora do modelo de ameaça local cooperativo |
| Replay após troca de identidade | boot/executor recusam antes de qualquer replay/aplicação |
| Instalação legítima pré-existente sem marcador | 1º boot cria identidade+marcador sem tocar registros — PASS |

Filesystem de rede entre hosts independentes segue **não provado** (limite
já declarado para locks SQLite).

## V4-FINAL-04 — Proveniência do soak de 30 min do 016C (CLASSIFICADO)

Evidência disponível: o soak rodou de uma **cópia em árvore** sincronizada
para `/tmp/opencode/gov013/src` (build dentro do container) enquanto a
árvore principal recebia os fixes finais; o commit `61cbc8f` caiu **durante**
o soak. Não há SHA registrado para a árvore exata da cópia — não inventamos
um. **Classificação honesta:** evidência complementar de **código
intermediário** (produto equivalente para o caminho exercitado: o harness
usa `createStore`/jobs/outbox diretamente, sem passar pela guarda de outbox
`realpath` posterior; logger/redact/runner já estavam na cópia). O ensaio
**não** é apresentado como executado sobre o commit final. Não repetimos o
soak de 30 min (instrução expressa).

## V4-FINAL-05 — Métricas ausentes (REGISTRADO)

| Métrica | Status no CSV (`t,rssMB,heapMB,done,pending,dbBytes`) |
|---|---|
| Séries RSS/heap/done/pending/dbBytes (120 amostras/15 s) | PRESENTES (`artifacts/gov016-soak30.csv`, SHA `c1db2777…`) |
| CPU durante os 30 min | **AUSENTE** (o "0 ticks" era janela de 3 s de login pendente, outra sonda) |
| externalMB/buffers do processo | AUSENTE no CSV (só rss/heap) |
| Páginas SQLite/checkpoints | AUSENTES (só `dbBytes` lógico do harness) |
| Idempotência de replay/outbox no soak | PARCIAL (writes contados no sumário do log, não por amostra) |

Conclusões permitidas: platô de RSS/heap **na janela e no workload medidos**
e crescimento de banco ≈187 B/job concluído. Conclusões **não** permitidas:
ausência de vazamento em horizontes maiores, CPU média do soak, capacidade
real de produção. Ensaios de resistência longos **não** foram repetidos para
preencher tabelas; benchmarks novos (planejamento/aplicação) trazem
dispersão (mediana/min/max, reps declarados).
