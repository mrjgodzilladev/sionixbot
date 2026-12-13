# PRODUCTION_READINESS_ROADMAP — GOV-SIONIX-012 (Etapas Q e R)

> Backlog priorizado + plano de fases para decisão do mantenedor.
> **Nada aqui está autorizado a executar** — cada fase exige deliberação própria.
> Impacto RAM/CPU de todos os itens de ferramenta/docs: zero no runtime
> (Doctor/Safe Update são offline e sob demanda); shim de compat e `DATA_DIR`
> são neutros (mesmas chamadas, nomes alternativos).

## 1. Backlog (P0 bloqueador · P1 alta · P2 melhoria · P3 futuro sob demanda)

### P0 — bloqueadores de release estável

| ID | Problema → fix mínimo | Evidência | Complex. | Critério de aceite |
| --- | --- | --- | --- | --- |
| P0-1 | Tarball não inicia em produção → asset de usuário com `dist/` pré-compilado (+ guia START c/ build p/ quem compila) | E-03 | Baixa (pipeline de pacote) | `npm ci --omit=dev` + `node dist/index.js` chega à checagem de token em Linux e Alpine |
| P0-2 | Crash em Node 22/24 → alias `DatabaseSync` nos 3 imports + matriz 22/24/26 + `engines` por faixa testada | E-09 | Baixa (3 linhas + CI matrix) | Smoke PASS 22.24/24.24/26.15; suíte verde em 24 e 26 |
| P0-3 | Perda silenciosa em disco efêmero → `DATA_DIR` + guias de volume/symlink por host | F-25/E-05 | Baixa | Ensaio “imagem reconstruída” preserva DB via volume nomeado no guia |
| P0-4 | Integração real não executada → executar INT reais sob autorização em 2 guilds descartáveis | Matriz real 50 NOT_RUN | Média (ambiente) | Relatório INT real arquivado; defeitos viram bugs |
| P0-7 | Sem procedimento de exclusão do operador (fere o dever “promptly” do Discord Terms §5b) → procedimento publicado **e executável** (manual assistido já vale p/ estável; ferramenta própria é Fase 4 sob autorização F1-RET-02) | PRIVACY §2; docs/retencao.md (só diretriz) | Baixa (procedimento) / Média (ferramenta) | Operador executa exclusão de fixture ponta a ponta seguindo só o documento |

### P1 — alta prioridade

| ID | Item | Complex. | Nota de proporcionalidade |
| --- | --- | --- | --- |
| P1-1 | `npm run doctor` offline (checks 1–6) reutilizando capacity/integridade/identidade | Média | Sem lógica nova de negócio; destrava P1-4/P2 de suporte |
| P1-2 | Safe Update **v1 checklist**: inventário + backup verificado + ensaio em staging reusando `npm run data` (troca automática renomeada só sob demanda real; **não** pré-requisito de estável) | Média | O motor de migração já é sólido; falta o cerco operacional |
| P1-3 | Trava single-instance (lockfile de processo liberado no shutdown limpo) | Baixa-média | Cuidado p/ não prender restart legítimo (stale-lock com heartbeat do processo) |
| P1-4 | Catálogo de erros nos pontos de boot/backup/register + causa do login no log | Baixa | Incremental; não reescrever o bot inteiro |
| P1-5 | Guias de hospedagem (SquareCloud/Discloud/Pterodactyl/Dockerfile-exemplo) + `.nvmrc` | Baixa (docs) | Dockerfile de exemplo é artefato de docs, não imagem oficial mantida |
| P1-6 | Knowledge Center: 1 guia de migração, desinstalação, Portal visual, FAQ “comando não aparece” | Média (docs) | Capturas só reais (ambiente autorizado) |
| P1-7 | Validar Studio real (OAuth/proxy) em ambiente autorizado | Média | Depende de P0-4/autorização |
| P1-8 | (absorvido pelo P0-7 p/ o gate de estável) Ferramenta própria de exclusão/retenção — desenho na Fase 4, implementação só c/ autorização F1-RET-02 | Média | Hoje: SQL manual do operador |
| P1-9 | Templates de issue/PR + política de suporte 1-página + confirmar vuln-reporting privado | Baixa | Decisões de tom são do mantenedor |
| P1-10 | Metadados: `repository/homepage/bugs`, topics, homepage do repo | Trivial | Sem tocar `main` antes de autorização própria |
| P1-11 | SEC-HIST-01R (rebaixado de P0 pós-V4: blobs = WAL/SHM de banco de teste, sem credenciais): purge no GitHub Support **antes do estável**; aceite formal basta p/ beta controlado | Externa | Mantenedor conduz; rascunho local pronto | Purge confirmado ou aceite em ata |
| P1-12 | LICENSE na default branch (gate **trivial** de release: chega com o merge; até lá o GitHub não detecta MIT) | Trivial no ato | E-10 | GitHub detecta MIT na página do repo |

### P2 — melhoria recomendada

npm exato→faixa; DB principal 0600 no primeiro boot (decisão: chmod com aviso);
checagem de drift de relógio no Doctor; wiki desligada ou stub-ponteiro;
CODE_OF_CONDUCT + nota de sucessão; glossário; ensaios Windows/macOS/ARM64
quando houver ambiente; “backend” de backup externo documentado (rclone/cron
do host como receita, sem código); página de limites (memória ≥256MB etc.).

### P3 — evolução somente sob demanda comprovada

i18n (mensagens PT-BR hardcoded hoje); automação interna de backup; manager
multi-bot p/ agências; sharding; qualquer “edição” paga — **não recomendar**
sem usuários reais pedindo e pagando custo de manutenção.

## 2. Fases propostas (agrupadas pelo caminho mínimo)

| Fase | Escopo (resumo) | Entrega verificável | Autorização |
| --- | --- | --- | --- |
| 1 Installation & Configuration | P0-2, P0-3 (DATA_DIR), P1-1 (Doctor MVP), P1-5, faixas de versão | Matriz Node verde; Doctor acerta E-03/E-04/E-06/E-09 | Código+docs locais; CI matrix |
| 2 Safe Update & Migration | P1-2 **v1 checklist** (inventário+backup verificado+ensaio em staging via CLI existente); guia único de migração; troca automática só sob demanda | Ensaio de update 2.1.0→atual e candidata→candidata em temp com rollback | Código local (checklist/CLI; ferramenta nova só se a v1 mostrar necessidade) |
| 3 Operational Reliability | P1-3, P1-4, perfis de backup, runbooks por falha (F-01…F-45) | Lock testado; catálogo nos pontos críticos; restore ensaiado cronometrado | Código local |
| 4 Security & Privacy | P1-8 (desenho; impl. só c/ F1-RET-02 liberada), checklist do operador (Terms §5), permissão 0600 DB | Procedimento executável em fixture; nenhuma exclusão real sem ordem | Desenho ok; implementação = autorização separada |
| 5 Knowledge & Support | P1-6, P1-9, P1-10, desinstalação/handover | Knowledge Center navegável; teste de tarefa com voluntários (se houver) | Docs + settings do GitHub (decisão mantenedor) |
| 6 Professional Distribution | P0-1, asset de usuário, SHA256SUMS, SBOM, política de canais/versões | Release asset ensaiado em install limpa produção | Pipeline local; publicar = Fase 8 |
| 7 Release Validation | P0-4 (INT reais), P1-7 (Studio real), bateria completa | Relatório de validação real; defeitos tratados | **Autorização específica de integração** |
| 8 Controlled Release | Tag/release/merge conforme gates | Release publicada c/ notas+checksums+SBOM; LICENSE na default | **Decisão explícita do mantenedor** |

**Caminho essencial p/ publicar:** Fases 1→6→7→8, com a v1 do Safe Update
(Fase 2) em paralelo recomendada — **não** é pré-requisito de estável na
forma completa. LICENSE na default (P1-12) e SEC-HIST-01R purge/aceite
(P1-11) entram no ato; P0-7 (procedimento de exclusão) fecha o estável.
Fases 3–5 podem rodar em paralelo ou logo após o beta controlado — não são
pré-requisitos absolutos se o mantenedor aceitar o risco registrado.
**Evolução posterior:** P2/P3 conforme demanda real.

## 3. O que NÃO fazer (anti-escopo registrado)

Reconstruir o que já funciona (migração/backup/scheduler); Redis/Postgres/
microsserviços “para parecer enterprise”; auto-update remoto; telemetria;
novos comandos para encher changelog; site de docs pesado quando Markdown
basta; qualquer automação de exclusão antes de F1-RET-02 ser implementada
sob autorização.

---

## Backlog definitivo encaminhado ao GOV-016 (consolidado no GOV-015C)

Classificação: **defeito confirmado** · hipótese · limitação · risco residual · melhoria. Nada aqui está autorizado até deliberação própria.

| ID | Item | Evidência atual | Estado | Prioridade | Critério de encerramento | Autorização |
| --- | --- | --- | --- | --- | --- | --- |
| V4-016-01 | Network Failure & Startup Cancellation: investigar retry/CPU/DNS/backoff/timeout/cancelamento/SIGTERM durante boot sem conectividade (observado no GOV-015: boot em netns girou em retry local consumindo CPU e ignorou término gracioso rápido; causa raiz **não demonstrada**) | Ensaio netnone GOV-015 (processo encerrado manualmente) | Defeito funcional provável (shutdown não responde prontamente sem rede) | Alta | Boot sem rede encerra em tempo limitado após SIGTERM; retry com backoff mensurável; testes em netns | Implementação em etapa própria |
| V4-016-02 | Offline Test Isolation: isolamento como propriedade verificável de procedimentos locais e CI (hoje: convenção + netns manual; CI roda com rede) | Suíte verde em `--network none` (193+1) | Limitação de processo | Média | CI/procedimento documentados executam a suíte sem egress por construção verificável | Mudança de workflow exige autorização |
| RES-014C-01 | Confinamento de fixtures do motor experimental (realpath/schema/tmp não bastam isolados; separação é estrutural: fora do pacote/entrypoints) | Testes + tar conferidos | Risco residual/limitação | Média | Executor produtivo delimitado por desenho próprio aprovado OU confinamento fortalecido demonstrado | Executor produtivo = autorização nova |
| RES-014C-02 | Doctor sem lock file: leitura por sinais+fingerprint sem exclusividade provada quando a coordenação ainda não existe | Comportamento atual + race residual documentada | Limitação | Baixa | Doctor adquire/verifica exclusividade em todos os estados, ou BLOQUEADO padrão sem lock | Decisão de desenho |
| RES-014C-03 | Outbox compartilhada: aviso de boot não previne concorrência entre instalações independentes com mesmo `AUDIT_OUTBOX_PATH` | Aviso implementado (015); replay cruzado possível se ignorado | Limitação (configuração insegura do operador) | Baixa | Proteção proporcional (ex.: vínculo outbox↔DATA_DIR) ou bloqueio explícito documentado como suportado | Desenho próprio |
| RES-014C-04 | Rastreabilidade de testes 183→185→194 | Reconciliada em `GOV014C_RESIDUAL_VERIFICATION.md` | **Resolvida documentalmente** | — | Manter registro | — |
| RES-014C-05 | Criptografia em repouso: requisitos aplicáveis (Terms §5c), controles (volume/backup do operador), decisão SQLCipher ou aceite formal | Matriz em `DATA_STORAGE_SECURITY_REPORT.md`; sem alegação de conformidade | Limitação/requisito aberto | Alta p/ contextos regulados | Decisão registrada + controle demonstrado no contexto-alvo | Decisão do mantenedor (dependência/migração) |
| P0-7/G-16 | Exclusão produtiva: planejador pronto; motor só sintético | `DATA_SUBJECT_ERASURE_REPORT.md` | Bloqueado por desenho | Alta | Executor produtivo + procedimento operacional validados sob autorização | Autorização específica (não reutilizar a do motor sintético) |
| SEC-HIST-01R | Purge pelo GitHub Support ou aceite formal | OPEN desde a Fase 0 | Risco residual de governança | Alta (pré-release) | Purge confirmado ou aceite assinado | Mantenedor conduz |
| VAL-EXT | Validação externa: integração real, OAuth real do Studio, hospedagens SaaS (SquareCloud/Discloud/Ptero/Pelican), Windows/macOS/ARM64, skill no Codex | NOT_RUN/não ensaiados | Limitação de evidência | Alta p/ release | Ensaios autorizados arquivados por ambiente | Autorizações específicas por ambiente |
| DIST-PUB | Publicação: LICENSE na default (trivial no merge), canal privado de segurança confirmado, link de contato legítimo, assinatura/autenticidade, decisão de release | G-14/G-18/G-20 | Pendências de publicação | Alta na hora do release | Release autorizada com checksums/SBOM/notas | Decisão explícita do mantenedor |

Dependências: V4-016-02 facilita ensaios de VAL-EXT; RES-014C-02 depende do desenho de exclusividade já existente; P0-7 depende de decisão jurídica do operador-modelo; DIST-PUB depende de G-14/G-15 resolvidos ou aceitos.

---

## Encaminhamento GOV-017A → GOV-017B (planejamento, sem execução)

Concluído localmente no 017A: executor (G-16 parcial), retenção somente
leitura, estratégia/verificação de criptografia, backup cifrado ensaiado
(GnuPG), residuais V4-FINAL-01…05 reconciliados, pacote experimental dirty.

**Dependências reais do GOV-017B (integração controlada futura):**
candidata versionada (commit/push autorizados) **antes** de qualquer ensaio
externo; infraestrutura criptografada demonstrável; política de privacidade
da aplicação preenchida pelo operador + contato real monitorado; aplicação
Discord dedicada e guilds descartáveis sob autorização específica;
credenciais futuras fora de repositório; matriz INT-01…50 reais; OAuth real
do Studio; procedimentos de limpeza das guilds de teste; critérios de
parada (qualquer vazamento/escopo errado interrompe); autorizações separadas
por ambiente. SEC-HIST-01R segue como ação manual do mantenedor. Nada disso
foi iniciado.
