# PRODUCTION_READINESS_MASTER_AUDIT — GOV-SIONIX-012

> Auditoria de prontidão (local, sem implementação). Complementos:
> `USER_PERSONAS_AND_JOURNEYS.md` · `INSTALLATION_COMPATIBILITY_REPORT.md` ·
> `UPDATE_AND_MIGRATION_AUDIT.md` · `SAFE_UPDATE_DESIGN.md` · `DOCTOR_DESIGN.md` ·
> `OPERATIONAL_FAILURE_MATRIX.md` · `BUSINESS_ADOPTION_REVIEW.md` ·
> `PRIVACY_AND_DATA_GOVERNANCE.md` · `BACKUP_AND_DISASTER_RECOVERY.md` ·
> `DOCUMENTATION_AND_SUPPORT_PLAN.md` · `DISTRIBUTION_AND_VERSION_POLICY.md` ·
> `PRODUCTION_READINESS_ROADMAP.md` · `RELEASE_GATE_MATRIX.md` · `GOV-SIONIX-012.md`.
> Conselhos abaixo são **simulações** (lentes de avaliação), não pessoas reais.

## 1. Resumo executivo (linguagem cotidiana)

O motor do SionixBot está maduro: ele sobe, migra bancos antigos sem perder
dados, faz backup confiável, se recupera de quedas e diz a verdade quando
não sabe se algo aconteceu. O que ainda não está pronto é a **embalagem ao
redor dele**: hoje ele só instala fácil em Linux com Node 26 e build
completo; em hospedagens comuns (Node 22/24, SquareCloud, Pterodactyl) ele
quebra ou nem começa — não por defeito do motor, mas porque o pacote não
vem pronto para produção e a compatibilidade está mais estreita do que o
mundo real. E nada de integração real com Discord foi executado ainda.
Publicar hoje como “estável para qualquer pessoa” geraria frustração e
risco de perda de dados em hosts errados. Beta = distribuição **controlada e privada** a operadores técnicos nomeados, somente Linux/VPS com disco persistente + Node 26 + build completo, com checklist escrita de backup/persistência e aviso “integração real NOT_RUN”. Download público (Preview) só após P0-1/P0-2/P0-3 + LICENSE na default (G-14). Estável só após integração real (Fase 7), sem waiver.

## 2. Estado atual confirmado (2026-12-12)

- Branch `feature/sionixbot-v2` = `be8b8e9` (local = remoto); `main` =
  `be2bbf3`; PR #2 OPEN nesse head; PR #1 CLOSED-substituída (branch preservada).
- Suíte **138/138** + Playwright **8/8**; CI verde push+PR (E-01).
- Working tree: somente registros locais pós-commit não versionados
  (relatórios GOV-008…012, PROJECT_STATE e ajustes de contagem; 4 relatórios
  modificados desde o GOV-011: DISTRIBUTION/EXECUTION/QA/RELEASE_READINESS) —
  nenhum commit/push foi feito no GOV-012; código de produção intocado.
- Cobertura: **81,7% linhas (3536/4328) · 78,4% funções (389/496)**.
  O 81,4%/78,2% do checkpoint era a medição da suíte de 107 testes
  (FINAL_AUDIT_REPORT.md); recálculo sobre a suíte atual (138) confirma
  81,7%/78,4% no HEAD — denominadores crescem com código novo.
- Nenhuma integração real com Discord executada. Matriz real INT-01…50:
  50 NOT_RUN. No QA Engine offline (contabilidade própria, QA_ENGINE_REPORT):
  10 executores sintéticos PASS + 40 NOT_RUN — evidência sintética, não da matriz real.

## 3. Inventário de capacidades (Etapa A)

✅ implementada+testada · ⚠️ parcial · 🧪 implementada, não validada (real) ·
📄 documentada, não implementada · 💤 suspensa de propósito · ❌ não suportada · ❓inconclusiva

| Capacidade | Classe | Nota |
| --- | --- | --- |
| Moderação (warn/ban/kick/timeout/softban/tempban/histórico) | ✅ | Resultado desconhecido tratado com confirmação (Fase 6) |
| Tickets + painel + política única de fechamento | ✅ | Transcrição 💤 |
| Sorteios/enquetes/sugestões/lembretes/AFK | ✅ | Jobs persistentes c/ lease |
| Lock (preserva permissão), slowmode, clear | ✅ | `lock_state` v7 |
| Painéis de cargo com aprovação/revalidação | ✅ | Legados suspensos de propósito |
| `/setup` `/config` `/status` `/help` honestos | ✅ | Globais só p/ operador |
| Prefixo opcional + boas-vindas | ⚠️ | Exigem intents privilegiadas+flags (2 interruptores) |
| Studio demo (memória) | ✅ | E2E Playwright |
| Studio real (OAuth/loopback/proxy) | 🧪 | Não validado contra Discord real |
| Backup/restore/report CLI + migrações 1–7 + outbox | ✅ | E-02/E-06/E-08 |
| QA Engine offline + contratos REST/Gateway locais | ✅ | Adaptador, não transporte real |
| Executor real “oficial” | ⚠️ Preparado, bloqueado | Live desabilitado por construção nesta build |
| Retenção/exclusão automática | 📄 | Diretriz aprovada; sem implementação/autorização |
| `snipe`, `nuke`, sanções por contagem | 💤 | Respostas explícitas de indisponibilidade |
| Doctor / Safe Update / catálogo de erros | 📄→proposta | Desenhos neste pacote (Fases 1–3) |
| Dockerfile, configs Square/Discloud/Ptero | ❌→proposta | Ausentes; guias Fase 1 |
| Desinstalação guiada, templates, Knowledge Center | 📄 | Fase 5 |
| Multi-instância/sharding/i18n | ❌ | Fora do desenho atual (single-process, PT-BR) |
| Suporte a Node 22/24 | ❌ hoje | E-09; shim proposto (P0-2) |
| Windows/macOS/ARM64 | ❓ | Não ensaiados neste ambiente |

## 4. Personas, jornada, instalação, atualização (síntese)

Detalhes nos documentos dedicados. Em uma frase cada: a jornada quebra na
instalação para quem não é técnico (Node exato + build + hosts sem imagem
26); a atualização é segura no motor e manual no processo; a persistência
depende de o operador saber que `data/` precisa morar em disco/volume real.

## 5. Backup, falhas, segurança, privacidade, empresa (síntese)

- Backup/restore: mecânica forte e provada; disciplina/agendamento = humanos.
- Falhas (45): núcleo resiliente; riscos dominantes são operacionais
  (F-01/F-02/F-25 P0; F-17 instância dupla P1).
- Segurança: minimização por desenho (Guilds-only, sem transcrição/snipe,
  redação, Studio loopback); supply chain enxuta (2 deps diretas, audit CI).
- Privacidade: mapa completo no doc dedicado; lacuna = exclusão por usuário
  e política-vitrine (Discord Terms §5) — problema do operador, assistido pela Fase 4.
- Empresa: OSS utilizável, **não** certificado, **não** serviço com SLA.

## 6. Performance e capacidade (Etapa L, com freios)

Comprovado sinteticamente: boot do núcleo ≈3,5 ms; fila de 500 jobs
≈63–65 ms; leitura SQLite ≈0,017 ms; escrita ≈46–52 mil ops/s nos perfis;
RSS ocioso ≈70 MB; soak 6.000 jobs sem vazamento. Não comprovado: mensagens
reais do Discord, >100 guilds sob gateway real, rate-limit real sob carga.
Leituras corretas: **mil instalações independentes** = problema resolvido
(cada uma é um processo modesto); **uma instalação com muitas guilds** =
single-process com caches limitados por desenho (membro cache 200) — os
números de SQLite **não** são capacidade de mensagens. Ambíguos ficam
como limites a declarar, não como metas vendidas.

## 7. Documentação, educação, acessibilidade, suporte

Engenharia está documentada; o **usuário novo** não. Faltam: guias por
host/SO, Portal visual, desinstalação, handover, FAQ de sintoma (“comando
não aparece”). Acessibilidade do Studio foi testada (teclado/foco/movimento
reduzido); a da instalação é terminal puro — declarar e melhorar via
Knowledge Center. Suporte realista: Issues/Discussions com templates +
Support Report do Doctor; nada de canal inventado.

## 8. Distribuição e versionamento

Hoje: fonte + tarball local sem release/tag; LICENSE invisível na default
branch. Proposta: canais Stable/Preview/Development, asset de produção com
`dist/`, checksums, SBOM do lockfile e assinatura como decisão futura
separada. Versão segue `3.0.0` candidata até a Fase 8.

## 9. Ensaios desta etapa (Etapa P; todos descartáveis/offline)

| ID | Ensaio | Resultado |
| --- | --- | --- |
| E-01 | Suíte+CI baseline, cobertura recalculada | 138/138; 81,7%/78,4%; divergência explicada |
| E-02 | Jornada 2.1.0→atual (backup CLI, migração, restore, v99) | Contagens íntegras; duplicados reconciliados; tempban manual; v99 recusado com saída (report funciona) |
| E-03 | Tarball em modo produção (`--omit=dev`) | **Falha**: sem `dist/`, `tsc` ausente → P0-1 |
| E-04 | Boot sem token / com placeholder | Recusa clara pré-rede, sem stack útil ao iniciante além do rastro |
| E-05 | `data/` como symlink p/ outro diretório | Funciona c/ WARN (base do workaround não documentado); disco efêmero sem isso = F-25 |
| E-06 | `data/` somente-leitura; DB corrompido | Recusa honesta c/ causa preservada |
| E-07 | Dois processos, 60 jobs | Claims disjuntos e completos (jobs seguros; gateway duplicaria) |
| E-08 | Disco cheio no backup (tmpfs 1 MiB em container; `ulimit` descartado) | `database or disk is full` (EN cru); parcial removido; fonte íntegra |
| E-09 | Containers Node 22/24/25/26 (+Alpine install/build/boot) | 22/24/25 sem alias `Database` → crash; 26.15 Alpine PASS |
| E-10 | Superfície GitHub (gh API read-only) | Sem homepage/topics/releases/tags; LICENSE só na candidata |
| E-10b | Downgrade: 2.1.0 real (container Node 20) sobre DB v7 | Lê sem derrubar; jobs/settings invisíveis; cria `config.json` — rollback correto é backup |

Limitações dos ensaios: sem Discord/token reais, sem Windows/macOS/ARM64
(sem qemu), sem carga real; Docker daemon indisponível (usado podman rootless).

## 10. O que aconteceria se fosse publicado hoje?

- **Usuário existente (2.1.0)**: migraria com dados preservados (E-02) —
  desde que pare o bot, faça o backup manual e não sobrescreva o `.env`.
  Tempbans legados continuariam exigindo ação manual (surpresa se não lida).
- **Iniciante**: provavelmente travaria no Node (host sem 26) ou no build
  de produção (SquareCloud/Pterodactyl) com stack traces em inglês — a
  promessa “para quem nunca programou” viraria abandono ou pedido de socorro.
- **Desenvolvedor**: instalaria do jeito do README dev e ficaria satisfeito
  com testes/migração/backup.
- **Comunidade/empresa**: tickets/moderação rodariam; tropeçariam em
  privacidade operacional (sem caminho de exclusão) e em suporte inexistente
  — apoio técnico teria de vir do próprio operador.
- **Hospedagem efêmera/Docker ingênuo**: perda silenciosa de dados na
  primeira reconstrução da imagem (F-25) — o pior desfecho possível.

## 11. O que já está suficientemente bom (não mexer sem motivo)

Motor de migração transacional versionado; backup online com identidade e
recusa de destino existente; lease de jobs + outbox idempotente; drenagem
de shutdown; recusa honesta de schema novo/corrompido; minimização de
intents; mensagens ao membro verdadeiras; suíte offline reproduzível;
QA Engine honesto (NOT_RUN declarado); Studio loopback com CSRF/sessão.
Mexer nisso sem bug comprovado violaria o princípio do projeto.

## 12. Riscos residuais (consolidados)

SEC-HIST-01R aberto; exclusão/expurgo não implementados (F1-RET-02 diretriz);
integração real e Studio real não validados; Node 22/24 incompatíveis;
hosts efêmeros sem guia; bus factor 1; wiki/topics vazios; link de contato
não localizado. Nenhum deles é novo — todos estão rastreados com dono claro.

## 13. Backlog, plano e gates

Ver `PRODUCTION_READINESS_ROADMAP.md` (P0–P3 + Fases 1–8) e
`RELEASE_GATE_MATRIX.md` (G-01…G-20). Caminho mínimo de publicação:
Fases 1→6→7→8, com a v1 do Safe Update (Fase 2) em paralelo recomendada
(não é pré-requisito de estável na forma completa); LICENSE na default
(P1-12, trivial) e SEC-HIST-01R purge/aceite (P1-11, higiene pré-estável)
no ato; P0-7 fecha o rótulo estável.

## 14. Conselhos e debate (simulados)

- **V1 Estratégia**: GO condicional — produto sustentável se a Fase 1
  (compat+Doctor) e o asset de produção (Fase 6) saírem; sem isso, adoção
  trava no install e o suporte explode no mantenedor.
- **V2 Experiência**: NO-GO para o público iniciante hoje — a promessa do
  README não se sustenta fora de Linux+Node 26; GO após Fases 1+5.
- **V3 Engenharia**: posição inicial “GO p/ beta já” **revista após o V4**
  (ver §16): beta só na definição controlada abaixo; estável universal NO-GO
  até gates da Fase 7.
- **V4 Auditoria**: REPROVADO como documento decisório na 1ª forma
  (sem artefatos, “beta” contraditório, §5 subestimado, severidade invertida);
  correções A1–A5/M1–M7 aplicadas nesta rodada → **aprovado com ressalvas**
  (§16). Veta estável e Preview público hoje; libera só beta controlado.
- **Divergência central**: V3 confiava no motor e liberava beta amplo; V2/V4
  vetam o rótulo “para todos” enquanto instalação/persistência dependerem de
  conhecimento de terminal. Síntese acordada após o V4: Beta = distribuição **controlada e privada** a operadores técnicos nomeados, somente Linux/VPS com disco persistente + Node 26 + build completo, com checklist escrita de backup/persistência e aviso “integração real NOT_RUN”. Download público (Preview) só após P0-1/P0-2/P0-3 + LICENSE na default (G-14). Estável só após integração real (Fase 7), sem waiver.

## 15. Decisões que o mantenedor precisa tomar

1. Aprovar a Fase 1 (shim Node 22/24 + matriz + `DATA_DIR` + Doctor MVP)?
2. Asset de usuário com `dist/` (Fase 6 antecipada p/ beta)?
3. Autorizar ambiente/ensaio de integração real (P0-4) e quando?
4. Seguir com purge SEC-HIST-01R ou aceitar formalmente o risco?
5. Liberação futura da implementação de retenção (F1-RET-02) — quando/sim?
6. Wiki: desligar, manter com stub, ou remover? Topics/homepage?
7. Assinatura de releases: GPG/minisign/nada (com custódia de chave)?
8. Template de suporte: issues-only ou também canal externo verificado?

*Nenhuma destas decisões foi tomada pelo GOV-012; ele só as prepara.*

## 16. Auditoria independente V4 e correções aplicadas (Etapa S)

Revisão somente-leitura por agente de IA separado (sessão
`ses_d92d37facffez9QZlGAGBvkXrj`; registro completo em `GOV-SIONIX-012.md`).

- **Veredito inicial:** REPROVADO como documento decisório (substância técnica
  confirmada; nenhum CRÍTICO de código) — A1 ensaios sem artefato sustentando
  gates ✅; A2 três definições de “beta”; A3 autorreferência incompleta;
  A4 Discord Terms §5 suavizado; A5 severidade invertida (SEC-HIST P0 ×
  exclusão P1). Médias M1–M7 (Node RC/piso 22.18, SquareCloud 26.15+prestart,
  Discloud generosa, Pelican×Pterodactyl, lacunas na matriz, profundidade do
  downgrade/header do createStore, complexidade Doctor/Safe Update) e BAIXA
  de contagens/proveniência.
- **Correções aplicadas nesta rodada:** evidências arquivadas
  (`GOV012_EVIDENCE.md` + `artifacts/gov012-evidence/`); definição única de
  beta/Preview/estável nos três documentos; §5 reescrito (criptografia em
  repouso, notificação ao Discord, §5b/§2d/§11/§9b; LGPD encarregado/ANPD);
  SEC-HIST→P1, LICENSE→gate trivial, novo **P0-7** (exclusão); Safe Update
  v1 = checklist (fora dos pré-requisitos de estável); Doctor =
  `npm run doctor` checks 1–6; matriz com F-44/F-45 e correções F-06/F-12/
  F-30/F-39; Discloud reclassificada; contagens e proveniências alinhadas.
- **Veredito pós-correção (registrado pelo auditor como consequência das
  correções):** aprovado com ressalvas. **Vetos mantidos:** estável em
  qualquer canal público; Preview público hoje; Safe Update completo como
  gate; assinatura como gate; waiver de INT real para o rótulo estável.
  **Liberação:** apenas beta controlado e privado nos termos da definição
  única (§1/§14), condicionado às correções documentais — sem público
  controlável, vale NO-GO até P0-1…P0-3.

*Fazer o necessário, fazer bem feito e consumir o mínimo de recursos possível.*
