# GOV-SIONIX-017A — Release requirements, privacy, encryption & administrative data governance (registro local)

> Diff **local não publicado** sobre `61cbc8fd4720266a044d3cbaba76e16f498e7649`.
> **Nenhum commit/push foi feito** (autorização do 016C não se estende).
> Nenhuma exclusão real, integração Discord real, retenção automática,
> criptografia de instalação real ou beta nesta etapa. GOV-017B **não**
> iniciado.

## Reconhecimento (Etapa A)

Diretório `/home/mrjgodzilla/Documentos/Github/sionixbot`, branch
`feature/sionixbot-v2`, HEAD `61cbc8f…` = remoto; `main be2bbf3…` e
`feature/sionixbot-modern-v1 8b3a713…` preservadas; PR #2 OPEN nesse head,
PR #1 CLOSED; zero tags/releases. Working tree inicial: apenas registros
locais pós-push do 016C (preservados). Ferramentas: `gpg`/`openssl`/
`podman`/`docker` presentes; **`age` ausente** (caminho documentado,
NOT_RUN). Runner offline oficial presente e usado em todos os ensaios de
produto. Os 13 documentos obrigatórios foram lidos integralmente; o ZIP de
levantamento (`2d31f4ce…`) confere com as cópias históricas.

## Decisões aplicadas (§1 do mantenedor)

SQLite nativo preservado · criptografia verificável de infraestrutura +
backups (sem SQLCipher) · executor administrativo implementado (execução
só sintética) · retenção somente-leitura · verificações residuais
direcionadas · SEC-HIST-01R manual · alterações locais até avaliação.

## Entregas por onda

- **Onda 1:** matriz de requisitos em fontes primárias consultadas em
  2026-12-13 (`RELEASE_REQUIREMENTS_REPORT.md`), papéis distinguidos,
  leitura §5c corrigida nos documentos ("commercially reasonable efforts"
  que *incluem* encryption at rest; backup ≠ banco ativo). Sem parecer
  jurídico; nenhuma conformidade declarada.
- **Onda 2:** `ENCRYPTION_INFRASTRUCTURE_REPORT.md` (ameaças, inventário de
  superfícies, estratégias por ambiente), Doctor **check 7** (OK só com
  sinal dm-crypt verificável; host real → AVISO honesto) e
  `ENCRYPTED_BACKUP_VALIDATION_REPORT.md` + guia (GnuPG sintético PASS;
  `age` NOT_RUN; chave separada documentada; nenhuma chave gerada).
- **Onda 3 (P0/G-16):** Privacy Executor produtivo delimitado
  (`PRIVACY_EXECUTOR_REPORT.md`): plano v2 por hash de conteúdo,
  confirmação integral, lock+transação+rollback, impedimentos/outbox
  bloqueantes, preservação de terceiros, text livre e jobs tratados
  (PRIV-01…08), recibos minimizados. PE-01…35 executados só sobre fixtures.
- **Onda 4:** Retention Planner somente-leitura (RP-01…24), capacidade
  reconfirmada (256 MiB / journal 8 MiB não-teto / 5.000 / 500 / 5.000 /
  32 KiB) e análise do soak histórico (≈187 B/job retido, sem extrapolação).
- **Onda 5:** residuais V4-FINAL-01…05 reconciliados
  (`GOV016C_FINAL_RESIDUAL_REPORT.md`): divergência 206×207 era suíte
  intermediária pré-commit; matriz final idêntica (251) em todos os
  ambientes; Playwright 8/8 em `--network none` (+CI local isolada);
  identidade de outbox SB-LOCK-004; proveniência do soak classificada como
  código intermediário; métricas ausentes registradas.
- **SEC-HIST-01R:** OPEN, ação manual do mantenedor; rascunho privado
  preservado intocado; nenhum envio/recuperação/reescrita.
- **Política para operadores:** `docs/privacidade/modelo-politica-privacidade.md`
  (adaptável, sem contatos inventados) + jornadas administrativas no
  Knowledge Center.

## Validação final local (§33)

| Ambiente | Descobertos | PASS | FAIL | SKIP | CANCELLED |
| --- | --- | --- | --- | --- | --- |
| Host 26.13.1 (runner) | 256 | 255 | 0 | 1 (`age`) | 0 |
| Containers 22.18.0 / 22.24.0 / 24.0.0 / 24.24.0 (`--network none`) | 256 | 250 | 0 | 6 (ambiente, nomeados) | 0 |
| Playwright em `--network none` | 8 | 8 | 0 | 0 | 0 |

Typecheck/build OK; QA Engine e contratos dentro da suíte; `check-docs`
limpo; `git diff --check` limpo; `npm audit` da etapa anterior inalterado
(sem dependências novas — `package.json` só ganhou scripts; lockfile sem
diff). Cobertura (arquivos carregados): **77,8% linhas (5321/6842) ·
83,7% funções (492/588)**; 84/94 arquivos do `dist` carregados (não
carregados: `index`, `web/demo`, `web/discord-access`, eventos com listener
e módulos deliberadamente desligados); executor-core 93,6%/100%,
retention-core 91,6%/100%. Valores sobre o código pós-correções da auditoria. Benchmarks proporcionais com dispersão em
`BENCHMARK_REPORT.md` (adendo 017A).

## Distribuição experimental (§31)

Pacote **dirty** regenerado e validado em instalação limpa sem rede
(doctor/support/privacy-plan dry-run/executor sintético/retention/backup/
demo HTTP 200; motor experimental ausente; **executor presente por
desenho**, com controles; retention sem apply):

| Artefato | SHA-256 | Notas |
| --- | --- | --- |
| `sionixbot-production-gov017a-experimental.tar.gz` | `fb3098beae51ae331b74013b01bb6f20987bf5bdefbc95351eefd061d5af1727` | 319.708 B, 160 payloads, `treeDirtyAtBuild=true`, base `61cbc8f…` |
| `sionixbot-production.tar.gz` (versionado 016C, preservado) | `1dd9dee3868f5e77c465fa8bf154e906b7699b2253ece8370b801e55c902594e` | inalterado |
| `sionixbot-source.tar.gz` (versionado 016C, preservado) | `343bb961ba301da345b045e0e5fd7dd41dd2d0ae9477e7d593df86736d11780b` | inalterado |

Nenhum artefato publicado como release. CI remota deste diff: **NOT_RUN**
(k/v futuras exigem autorização).

## Gates (§34, sem alteração de critérios)

**13 aprovados** (G-01…G-11 revalidados localmente no diff, G-17, G-19) ·
**3 condicionados** (G-15 SEC-HIST-01R; **G-16 parcial** — implementado e
validado sinteticamente, não publicado/distribuído; G-18) · **4 pendentes**
(G-12/G-13 NOT_RUN reais, G-14, G-20). G-02 do diff: NOT_RUN. Resultados
históricos de `61cbc8f` preservados integralmente.

## Auditoria focada e deliberação dos conselhos

Auditoria focada por agente de IA independente (somente leitura, sondas em
fixtures/`--network none`): **1ª rodada NÃO LIBERO** — 2 ALTA (A1:
minimização de jobs falhos por lista-negra refutada com payload softban
real; A2: tabela legada `reminders` invisível ao executor), 1 MÉDIA (B1:
adulteração de `action`/`rowHash`/conjunto não recusada) e 4 BAIXAS.
Correções aplicadas na causa (allowlist no payload falho; categoria
`reminders.user`; validação estrita do plano; backs C1/D1/D2/F1) com testes
de regressão. **Re-verificação: LIBERO a entrega local ao mantenedor** —
ALTAs/MÉDIA/BAIXAS corrigidas e reproduzidas por sondas independentes;
números finais (256 testes, cobertura, pacote `fb3098be…`) conferidos;
resíduos apenas BAIXA registrados (título do teste da dimensão-moderador,
apagamento de job terminal de terceiro via dimensão-moderador, sem teste de
corrida D1, `mount.source` cru, nome-padrão do builder sem env). O veredito
não declara release, encerramento do G-16 nem autorização real.

**Conselhos simulados (lentes de governança, não pessoas reais):**

- **V1 Estratégia:** GO — SQLite preservado, custo zero de serviços; a
  criptografia por infraestrutura mantém o produto simples e auditável.
- **V2 Experiência:** GO com ressalvas — jornadas do operador claras nos
  guias; o check 7 é honesto mas exige leitura atenta do "NÃO VERIFICADA".
- **V3 Engenharia:** GO — plano por conteúdo, allowlist, transações e
  matriz reproduzível; a rodada de auditoria elevou de fato a qualidade.
- **V4 Auditoria:** aprovou **após correções**; vetos mantidos a release,
  a conformidade automática e a qualquer execução real nesta etapa.

Divergência registrada: V1/V3 aceitariam linguagem mais otimista sobre a
prontidão ("muito próximo"); V4 sustentou "parcial" para G-16 e a
formulação restrita — prevaleceu a redação restrita.

## Dependências do GOV-017B (só planejamento, §39)

Consolidação versionada sob autorização; infraestrutura criptografada
demonstrável por instalação; política da aplicação preenchida + contato
real; app/guilds descartáveis dedicados e credenciais futuras; matriz real
de 50 cenários; OAuth do Studio; limpeza e critérios de parada; autorizações
por ambiente. Nada iniciado.

*Fazer o necessário, fazer bem feito e consumir o mínimo de recursos possível.*

---

## Adendo GOV-SIONIX-017AC (consolidação pré-commit)

Verificações V4-017A-01…05 executadas sobre este diff: sugestões do titular
passaram a casca desvinculada com votos de terceiros preservados
(V4-017A-01, com ajuste de contadores); Doctor check 7 por superfície
(banco/outbox externa/backups, helpers puros testados); suíte
`rootless-permissions` + skip nomeado do harness sob mapeamento rootless
(0 falhas nas três configurações); ensaios RE-01…16 de restore/reaplicação
(recibo com identidade da instalação, falha de gravação pós-commit nunca
anuncia rollback); gates reconciliados por camada em
`RELEASE_GATE_MATRIX.md`. Contagens finais do código consolidado: **270
testes** (host 269 PASS + 1 skip; containers 258 PASS + 12 skips de
ambiente), cobertura 77,9%/84,0% — os números 256/77,8% acima permanecem
como registro da corrida intermediária pré-017AC. Pacote experimental
pré-commit `8027826a…` (160 payloads). Commit/push/CI/versionados:
registrados em `GOV-SIONIX-017AC.md` (local, pós-push).
