# PROJECT_STATE — SionixBot 3.0.0 (checkpoint de encerramento)

> Iniciativa Quality & Experience **encerrada** por decisão do mantenedor.
> Desenvolvimento congelado; manutenção controlada (ver §10).
> Este documento é a fotografia local do estado — não substitui os relatórios
> por fase (`EXECUTION_REPORT.md`, `FINAL_AUDIT_REPORT.md`, `QA_REPORT.md`…).

## 1. Identificação

| Campo | Valor |
| --- | --- |
| Repositório | https://github.com/mrjgodzilladev/sionixbot (`origin`) |
| Branch candidata | `feature/sionixbot-v2` |
| Commit candidato publicado | `0c493ea5976f35c4ce093aec17c496a848f204d3` (local == remoto; ver adendo GOV-017D) |
| Versão | `3.0.0` **candidata** (sem release; versão não alterada nesta iniciativa) |
| Runtime | Node v26.13.1 / npm 12.2.3 (pinados em `package.json` engines + CI) |
| Dependências diretas | `discord.js` 14.27.0 (lockfile), `dotenv` — nenhuma dependência nova foi adicionada em nenhuma fase |

Histórico de publicação: `2358634` (base Fases 1–4) → `8d7cbbb` (Fases 1–4) →
`ed235b5` (fix E2E) → `be8b8e9` (QA Engine GOV-010/011). `main` permanece
`be2bbf3` (histórico reescrito na Fase 0 com autorização, sem os blobs de teste).

## 2. Working tree (local, pós-checkpoint)

- HEAD commitado e publicado: `be8b8e9` (árvore limpa de código).
- Alterações **locais não commitadas** (registros pós-commit, aguardando
  autorização para publicar): `DISTRIBUTION_REPORT.md`, `EXECUTION_REPORT.md`,
  `RELEASE_READINESS.md` modificados; `GOV-SIONIX-008.md`,
  `GOV-SIONIX-009.md`, `GOV-SIONIX-011.md`, este `PROJECT_STATE.md` novos.
- Artefatos locais fora do Git (`artifacts/`): tarball do candidato
  (`sionixbot-candidate.tar.gz`, 159 arquivos, SHA-256 `4c42c6cd…`),
  manifesto, capturas do Studio (`estudio-fase3/`), evidência do QA Engine
  (`qa-engine-report.json`) e rascunho privado ao GitHub Support
  (`GITHUB_SUPPORT_REQUEST.txt`).

## 3. Testes, CI e cobertura

| Verificação | Resultado |
| --- | --- |
| `npm test` (unitários/integração sintéticos) | **138/138** |
| Playwright (`npm run test:e2e`) | **8/8** (demo: fluxo, responsivo 320–1920, teclado, resposta atrasada) |
| Typecheck / build / sintaxe | OK |
| `npm audit --audit-level=high` | 0 vulnerabilidades |
| CI remota do commit `be8b8e9` | push 49051972071 **SUCCESS** · PR 49051977200 **SUCCESS** |
| Cobertura (V8 nativo, suíte de 138) | **linhas 81,7% (3536/4328) · funções 78,4% (389/496)** · branches: não produzidos pela ferramenta |
| Instalação limpa do pacote | `npm ci` (0 vulns) + build + 138/138 + demo HTTP 200 |

Contagem histórica de testes: Fase 0 = 17 · Fase 1 = 57 · Fase 2 = 80 ·
Fase 3 = 95 · Fase 4 = 103 · consolidação = 107 · GOV-011 = **138**.

## 4. Benchmarks (referência, ambiente do mantenedor)

- Inicialização do núcleo ≈3,5 ms; fila simulada de 500 jobs ≈63–65 ms
  (série histórica 56,9 → 58,9 → 63,3 ms sem dispersão na origem: **não
  conclusivo como regressão**, custo ≈0,0128 ms/job).
- Leitura SQLite mediana ≈0,017 ms; escrita ≈0,013–0,020 ms/op estáveis de
  100→5000 operações; RSS ocioso ≈70 MB; CPU ociosa <0,1% de um núcleo.
- Soak anterior: 6.000 jobs com reinício do loop, timers a 0, heap +0,1 MiB
  pós-GC. Detalhes e metodologia: `BENCHMARK_REPORT.md`.

## 5. Arquitetura atual (resumo)

- **Runtime:** CommonJS `src/` compilado para `dist/` via `tsc`
  (`allowJs`, `checkJs:false`; tipos estritos só nos módulos `.ts`:
  `authorization`, `config-contract`, `redact`). Client discord.js com
  intents mínimas (Guilds; demais sob flags de ambiente).
- **Persistência:** SQLite nativo (`node:sqlite`, WAL) com migrações
  versionadas 1–7 em transação única, settings por guild com revisão
  otimista, fila de jobs persistente com lease, auditoria de moderação com
  outbox durável idempotente (`op_id`) e restauração validada por identidade.
- **Superfícies:** slash commands + prefixo opcional, componentes com
  política única de autorização, Studio opcional (HTTP nativo, OAuth2+PKCE,
  CSRF, sessões, allowlist de origem) desacoplado do bot.
- **QA Engine (dev-only):** `qa-engine/` + `test/qa-engine*.test.js` +
  skill `.agents/skills/sionixbot-qa/` — **nunca** importado pelo runtime.

## 6. Funcionalidades disponíveis e suspensas

**Disponíveis:** moderação completa (warn/ban/kick/timeout/softban
recuperável/tempban com revisão manual/histórico), tickets com painel e
política única de fechamento, sorteios com estados terminais, enquetes,
sugestões, lembretes persistentes, AFK, lock com preservação de permissão,
slowmode, painéis de cargos com aprovação, boas-vindas (com intent+flag),
passatempos utilitários, `/setup`+`/config`+`/status` diagnósticos, Studio
opcional com observabilidade.

**Suspensas de propósito:** transcrições de tickets (sem política aprovada),
`snipe` e `nuke` (respostas explícitas de indisponibilidade), sanções
automáticas por contagem de avisos. Nenhuma foi removida.

## 7. Como reutilizar o QA Engine

```bash
npm test                                   # suíte completa (138)
npm run qa:engine                          # runner standalone -> artifacts/qa-engine-report.json
node scripts/qa-engine-run.js              # idem, sem npm
NODE_V8_COVERAGE=./coverage npm test && node scripts/coverage-report.js ./coverage
npm run benchmark                          # núcleo (scripts/benchmark.js)
node scripts/benchmark-phase2.js           # cargas 100–5000
node --expose-gc scripts/stability-phase4.js
```

Leitura obrigatória antes de mexer: `.agents/skills/sionixbot-qa/SKILL.md`,
`QA_ENGINE_REPORT.md`, `DISCORD_INTEGRATION_MATRIX.md` (INT-01…50).
Modo padrão é offline; qualquer modo real exige as guardas de
`qa-engine/preflight.js` + autorização específica (nunca via chat com tokens).

## 8. Estado das PRs

| PR | Estado | Head | Notas |
| --- | --- | --- | --- |
| #2 (candidata) | **OPEN** | `be8b8e9` | 3 commits à frente da `main`; CI verde nos dois eventos |
| #1 (modern-v1) | **CLOSED** (substituída) | `8b3a713` | Branch preservada; fechamento sem perda (ancestral direto) |

## 9. Pendências de segurança e governança

| Item | Estado | Responsável/ação |
| --- | --- | --- |
| SEC-HIST-01R | **OPEN** | Mantenedor encaminha purge ao GitHub Support (rascunho local pronto; objetos seguem recuperáveis por hash até lá) |
| F1-RET-02 | **OPEN (implementação)** | Política aprovada como diretriz; expurgo não implementado/autorizado; risco de crescimento monitorado |
| Integração real Discord | **NOT_RUN** | Matriz de 50 cenários pronta; aguarda ambiente descartável + autorização específica de execução |
| Skill no Codex | **Não verificada** | Carregamento comprovado só no OpenCode deste ambiente |
| Link de contato (relato do Recicle) | **Não localizado** no workspace | Nenhum destino inventado; verificar fora do repo se aplicável |
| Resíduos de auditoria | Baixos/documentados | TOCTOU do softban, ops além do drain, throttle de alertas, lock×unlock opostos (`FINAL_AUDIT_REPORT.md`) |

## 10. Política de manutenção e critérios de retomada

Congelado o escopo funcional. Mudanças futuras apenas por: bug comprovado,
vulnerabilidade, regressão, mudança relevante da API do Discord, problema de
desempenho mensurado, feedback de usuários ou necessidade concreta de
manutenção — sempre com testes sintéticos, auditoria proporcional e, para
operações remotas (commit/push além da branch autorizada, registro de
comandos, integração real), autorização específica do mantenedor.

Para retomar desenvolvimento (nova iniciativa numerada), são necessários:
(1) deliberação explícita dos conselhos; (2) escopo fechado e critérios de
aceite; (3) decisão sobre SEC-HIST-01R e F1-RET-02; (4) ambiente de teste
aprovado se a integração real entrar no escopo. Sem isso, o estado esperado é
**somente leitura + correções de segurança questionadas caso a caso**.

## 11. Autorizações vigentes (resumo)

- Vigentes: manutenção local do código/relatórios; uso do QA Engine offline.
- **Não vigentes:** commit/push novos (exceto os já publicados), merge,
  release, tags, alteração da `main`, reescrita de histórico, exclusão de
  dados, ativação de retenção/transcrições, conexão ao Discord real.

---

*Fazer o necessário, fazer bem feito e consumir o mínimo de recursos possível.*


---

## GOV-SIONIX-013 — Installation, Distribution & Data Safety (local, não publicado)

Trabalho local sobre `be8b8e9` (sem commit/push). Principais resultados:

- **Compatibilidade:** adaptador `node:sqlite` (`Database ?? DatabaseSync`);
  engines `>=22.18.0 <23 || >=24.0.0 <25 || >=26.13.1 <27` (pisos testados);
  suíte 154 testes verde em 22.18.0/24.0.0 (containers) e 26.13.1 (host).
- **DATA_DIR:** resolução retrocompatível + guarda anti-banco-vazio + outbox
  acoplado; Doctor e testes de integração próprios.
- **Doctor:** `npm run doctor` checks 1–6, somente leitura de verdade
  (`immutable=1` p/ WAL limpo; WAL ativo = BLOQUEADO), JSON opcional.
- **Pacote de produção:** 103 payloads / ~106 KB, `dist/` pré-compilado,
  SHA256SUMS + SBOM + PACKAGE_INFO (experimental, origem não versionada);
  instalação `--omit=dev` validada de ponta a ponta.
- **Suíte/cobertura:** 206 testes; cobertura agregada recalculada
  77,4% linhas / 82,3% funções (merge V8 corrigido; ver QA_REPORT).
- Pendências inalteradas: SEC-HIST-01R, F1-RET-02 (sem exclusão), integração
  real NOT_RUN, beta adiado, Codex não verificado.


---

## GOV-SIONIX-013C — consolidação publicada (atualização local pós-push)

Commit `7c0b26a` na `feature/sionixbot-v2` (push normal), CI remota verde
(push 49060865894 + PR 49060870814, matriz Node). Artefatos versionados
locais regenerados de árvore limpa (produção: 109 payloads, SHA-256
`9be1e028…`; fonte: 235 entradas, SHA-256 `7083bfa5…`). Gates: 12 aprovados,
2 condicionados, 6 pendentes. Registro completo em `GOV-SIONIX-013C.md`.
Nenhum commit adicional foi feito só para registrar estes números.


---

## GOV-SIONIX-014 — Operational Reliability, Security & Privacy (local)

Sobre `7c0b26a` (sem novo commit nesta etapa): lock single-instance via
SQLite dedicado (SB-LOCK-001), Doctor integrado à exclusividade, Support
Report (`npm run support:report`), catálogo `docs/erros-operacionais.md`,
planejador de exclusão dry-run + motor sintético fora do pacote
(SB-PRIVACY-001), guia de incidentes. Suíte local: 183 testes.
Pendências inalteradas: SEC-HIST-01R, F1-RET-02/P0-7 (produção), integração
real NOT_RUN, beta adiado.


---

## GOV-SIONIX-014C — consolidação publicada (atualização local pós-push)

Commit `6918243` na `feature/sionixbot-v2` (push normal), CI remota verde
(push 49066655311 + PR 49066659214, matriz Node). Artefatos versionados
locais regenerados de árvore limpa (produção 115 payloads SHA-256
`1521e44e…`; fonte 235 entradas SHA-256 `a88bcba3…`). Exclusividade, Doctor,
Support Report e planejador de privacidade (dry-run) consolidados;
aplicação de exclusão em produção segue bloqueada por desenho.


---

## GOV-SIONIX-015 — Knowledge Center local (sem publicação)

Knowledge Center em Markdown publicado apenas localmente no repositório
(índice por nível, quick start, referência de comandos/configuração,
hospedagem, operação, segurança, privacidade, FAQ, empresas, dev),
verificador documental limpo, jornadas simuladas (3 independentes) com
correções aplicadas e auditoria V4 de documentação aprovada com ressalvas.
Ocorrência 401 do GOV-014C classificada como tentativa externa confirmada
(sem credencial real; isolamento preventivo provado com rede cortada).
Nenhum commit/push/publicação nesta etapa; G-17 aprovado localmente.


---

## GOV-SIONIX-015C — Knowledge Center consolidado (atualização local pós-push)

Commit `f207cfd` na `feature/sionixbot-v2` (push normal), CI remota verde
(push 49070436751 + PR 49070440966, matriz Node). Artefatos versionados
locais regenerados de árvore limpa (produção 150 payloads SHA-256
`e060898f…`; fonte SHA-256 `f2c5c812…`). G-17 aprovado sobre a candidata
versionada; backlog do GOV-016 consolidado no roadmap. Nenhum commit
adicional foi feito só para registrar estes números.


---

## GOV-SIONIX-016 — validação final local (sem publicação)

Feature freeze respeitado (só correções/segurança/testes/docs). Isolamento
obrigatório implementado (`scripts/run-offline.js`, suíte verde em netns),
spin de startup corrigido na causa (logger/redact), confinamento do motor
por registro de fixtures, Doctor AVISO honesto sem lock. Suíte: 202 testes
(host). Backlog consolidado do GOV-017 em `PRODUCTION_READINESS_ROADMAP.md`.
Nenhum commit nesta etapa.


---

## GOV-SIONIX-016C — candidata consolidada (atualização local pós-push)

Commit `61cbc8f` na `feature/sionixbot-v2` (push normal), CI remota verde
com fases isoladas (push 49074265599 + PR 49074268492). Artefatos
versionados locais regenerados de árvore limpa (produção 150 payloads
SHA-256 `1dd9dee3…`; fonte SHA-256 `343bb961…`). Isolamento de testes,
lifecycle de rede, outbox compartilhada impedida e confinamento
experimental consolidados; backlog do GOV-017 em
`PRODUCTION_READINESS_ROADMAP.md`. Nenhum commit adicional foi feito só
para registrar estes números.


---

## GOV-SIONIX-016C — soak de 30 minutos concluído (registro local)

Soak integral executado em container sem rede (1.801 s, 141.637 jobs, 0 falhas
terminais, quick_check ok, RSS em platô ~119 MB). Série preservada em
`artifacts/gov016-soak30.csv` (SHA-256 `c1db2777…`). O commit `61cbc8f` foi
publicado antes do fim do soak (registrado no `GOV-SIONIX-016C.md`); o soak
não altera o código commitado. Nenhum commit adicional por estes números.

---

## GOV-SIONIX-017A — privacidade, criptografia e governança (local, sem commit)

Diff local sobre `61cbc8f` (não publicado): Privacy Executor + Retention
Planner somente-leitura + Doctor check 7 + identidade de outbox + CI com
E2E isolado + Knowledge Center (exclusão/backup/criptografia/política
modelo) + 8 relatórios novos. Validação: suíte 256 (host 255 PASS + 1 skip
`age`), matriz 22.18.0/22.24.0/24.0.0/24.24.0 em containers sem rede
(250 PASS + 6 skips de ambiente), Playwright 8/8 em `--network none`,
cobertura 77,8% linhas (5321/6842) · 83,7% funções (492/588). Pacote
experimental dirty regenerado (160 payloads) sem substituir os artefatos
versionados do 016C. **Nenhum commit/push** (aguarda deliberação). Detalhes
em `GOV-SIONIX-017A.md` (local).

---

## GOV-SIONIX-017AC — candidata consolidada (atualização local pós-push)

Commit `e479499` na `feature/sionixbot-v2` (push normal), CI remota verde
com isolamento inclusive no Playwright (push 49135433203 + PR 49135438786).
Artefatos versionados de árvore limpa: produção SHA-256 `c75d3fe6…`
(160 payloads, dirty=false), fonte `2daeeed7…`. Gates: 14 aprovados,
2 condicionados, 4 pendentes (G-16 atendido na candidata). GOV-017B não
iniciado; dependências em `GOV-SIONIX-017AC.md`.
