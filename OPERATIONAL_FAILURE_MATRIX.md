# OPERATIONAL_FAILURE_MATRIX — GOV-SIONIX-012 (Etapa G)

> Probabilidade = qualitativa (B/M/A) **sem dados de campo** — não é telemetria.
> “Comportamento atual” descreve o código/docs de hoje; evidência aponta o ensaio
> ou suíte que o sustenta. Hipótese ≠ vulnerabilidade confirmada.

## 1. Instalação e configuração

| ID | Falha | Prob×Impacto | Comportamento atual | Detecção/Recuperação | Evidência | Prioridade |
| --- | --- | --- | --- | --- | --- | --- |
| F-01 | Node 22/24 (default de hosts) | A×A | Crash `Database is not a constructor` + stack | Nenhuma amigável hoje | E-09 | **P0** (shim Fase 1) |
| F-02 | Pacote produção sem build (`dist/` ausente, tsc devDep) | A×A | `MODULE_NOT_FOUND` ou `tsc: not found` | Nenhuma | E-03 | **P0** |
| F-03 | Token ausente/placeholder | M×B | Recusa clara pré-rede ✅ | Mensagem acionável | E-04 | — (ok) |
| F-04 | Token de outra aplicação (register) | M×M | Recusa no register; no boot trava em “Falha ao iniciar sessão” genérica | Registro valida app; boot não distingue | register.js; index.js:90 | P1 (catálogo) |
| F-05 | Intent ligada no código, desligada no Portal (4014) | M×M | Desconexão; log genérico de login | Nenhuma específica | Discord docs jun/2026 | P1 (Doctor+catálogo) |
| F-06 | Porta 3840 ocupada (Studio) | M×M | **Derruba o boot inteiro**: o bind é aguardado dentro do try único, antes do login (`index.js:83-91`) — erro cru de bind no log e exit(1) | Log | Código (ordem de boot); bind real 🧪 | **P1** |
| F-07 | Disco cheio no backup | B×A | Recusa `disk I/O error` (EN), parcial removido ✅ | Log cru | E-08 | P2 (humanizar) |
| F-08 | `npm ci` interrompido | B×B | Repetir resolve (idempotente npm) | CI/manual | Padrão npm | — |
| F-09 | IDs digitados errados no register | A×B | Recusa única (“mesmos IDs do .env”) | Mensagem | register.js | P2 (guia visual) |

## 2. Uso e operação

| ID | Falha | Prob×Impacto | Comportamento atual | Detecção/Recuperação | Evidência | Prioridade |
| --- | --- | --- | --- | --- | --- | --- |
| F-10 | Comandos não registrados | M×M | Bot sobe; `/` não lista (guild-scoped) | Sintoma silencioso | register.js (guild only) | P1 (guia “se não aparece”) |
| F-11 | Painel antigo (cargos) | M×M | Suspenso de propósito; recriar c/ `/rolebutton` | Aviso no uso | Migração E-02/docs | — (ok, documentado) |
| F-12 | Canal/cargo apagado (unitário e **em massa**: categoria inteira) | M×A | Erros por comando; em massa, tickets abertos órfãos mantêm a unicidade 1-aberto (usuário não abre novo ticket até reconciliar) e `lock_state` acumula linhas mortas | `/status` órfãos de ticket (admin); limpeza manual | Fase 3 | P2 |
| F-13 | Bot removido da guild | B×B | Para de responder lá; dados locais permanecem | — | — | P2 (runbook) |
| F-14 | Permissões alteradas no Discord | M×M | Ações negadas c/ erros Discord traduzidos em parte | Logs/mensagens | Suíte mod | P2 |
| F-15 | Dois moderadores, mesma ação | M×B | Lease+revalidação reduzem duplicidade; ticket-close serializado* | Testes concorrência Fase 1/3 | Suíte | — (*lock em memória por processo; 2 processos = F-17) |
| F-16 | Resultado externo desconhecido (rede) | M×A | Ban/softban **confirmam antes de afirmar** ✅ (`*-unconfirmed`) | Auditoria honesta | phase6-advanced | — (ok) |
| F-17 | **Duas instâncias no mesmo DB** | M×A | Jobs c/ lease não duplicam (E-07 ✅); **comandos/gateway duplicam** (respostas e ações 2×) | Nenhuma trava hoje | E-07 (jobs) | **P1** (single-instance lock) |
| F-18 | Interação expirada (3s ack) | M×B | Simulator+contrato: 10062; produto: defer pattern | Suíte | qa-engine | — |
| F-19 | Módulo desativado usado | B×B | Resposta de indisponibilidade (setup manda) | `/config ver` | Fase 3 | — |

## 3. Infraestrutura

| ID | Falha | Prob×Impacto | Comportamento atual | Detecção/Recuperação | Evidência | Prioridade |
| --- | --- | --- | --- | --- | --- | --- |
| F-20 | Internet/Discord fora | M×M | discord.js reconecta (REST timeout 15s, retries 2); boot falha c/ log genérico | Log | index.js | P2 (catálogo) |
| F-21 | Rate limit Discord | M×M | Backoff da lib + throttle interno de alertas | Contrato REST local (adaptador) | qa-engine | P2 (real 🧪) |
| F-22 | Relógio errado | B×M | Jobs por timestamp: vencem cedo/tarde; sem checagem | Nenhuma | — | P2 (Doctor: drift) |
| F-23 | Reinício/queda abrupta | M×M | WAL+lease+outbox: recupera jobs/pendências ✅ | Replay no boot | phase6 restart | — |
| F-24 | Banco corrompido | B×A | Recusa subir c/ causa + ponteiro docs ✅ | Restore de backup | E-06 | P1 (Doctor aponta backup) |
| F-25 | Volume perdido (host efêmero) | M×A | DB some na reconstrução se `data/` na imagem | Nenhuma (silencioso!) | E-05 workaround | **P0** docs+`DATA_DIR` |
| F-26 | Processo duplicado na hospedagem | M×M | Mesmo F-17 | Painel externo conta | — | P1 (idem F-17) |
| F-27 | RAM estourada (host 100–256MB) | M×M | OOM kill do host; sem degradação graciosa | Log do host | RSS ~70MB medido | P2 (recomendar ≥256MB) |
| F-28 | Banco >256MiB | B×M | Recusa subir c/ diagnóstico ✅ | `report` orienta limpeza manual (retenção não automatizada) | store.js | P2 |
| F-29 | Backup indisponível na hora H | M×A | Sem backup = sem volta (restore é o único caminho) | Doctor checaria idade | — | P1 (perfil de backup) |

## 4. Erros humanos

| ID | Falha | Prob×Impacto | Comportamento atual | Prevenção existente |
| --- | --- | --- | --- | --- |
| F-30 | Token compartilhado/commitado | B×A | Redação em logs/erros reduz vazamento local; **GitHub é público**: `.env`/DB no repo = incidente. Precedente real neste repo: SEC-HIST-01R (WAL de teste publicado por engano, 2026-10-25) | `.gitignore` + redact (suíte) |
| F-31 | DB publicado em issue/repo | B×A | SECURITY.md proíbe explicitamente; nada técnico impede upload manual | Docs (P2: Doctor lembra antes de anexar) |
| F-32 | Update sobre a pasta errada / ZIP por cima | M×A | Sobrescreve código; `data/` pode regredir (SquareCloud idem) | MIGRATION_GUIDE manual |
| F-33 | `.env` substituído na atualização | M×A | Bot sobe com token errado → F-04 genérico | Preservar no procedimento |
| F-34 | Credencial prod em ambiente de teste | B×A | Register exige IDs iguais `.env`↔args (reduz troca acidental) ✅ | register.js |
| F-35 | Restore de backup antigo sem revisar | M×M | Ressuscita dados já apagados no Discord/DB; jobs vencidos disparam | docs/privacidade.md avisa; runbook Fase 3 |
| F-36 | Confundir candidata × estável | M×M | README/CHANGELOG avisam; GitHub não tem release p/ ancorar | Canal de release (Fase 6) |
| F-37 | Misturar DBs de clientes (agência) | B×A | Schema aceita qualquer DB identidade SionixBot (correto p/ 1 cliente) | Inventário Fase 2 |

## 5. Externos

| ID | Falha | Prob×Impacto | Comportamento atual | Mitigação |
| --- | --- | --- | --- | --- |
| F-38 | Discord muda API/intents | M×M | Intents mínimas por desenho; review anual >10k usuários (jun/2026) | Revisão anual documentada (Knowledge Center) |
| F-39 | Node 26 EOL (2029-04) / 24 EOL (2028-04) | A×M (certeza de calendário: EOLs já publicados) | Pin atual expira com a linha | Faixas + matriz CI contínua (Fase 1) |
| F-40 | Vuln em discord.js/dotenv | B×A | Lockfile 14.27.0 (14.28.1 já existe); `npm audit` na CI ✅ | Update de patch via Fase 1/3 |
| F-41 | Pacote adulterado na distribuição | B×A | SHA-256 no manifesto local; **sem assinatura** | Fase 6 (checksums + assinatura) |
| F-42 | Mantenedor indisponível (bus factor 1) | M×A | Sem política de sucessão documentada | Governança Fase 5 |
| F-43 | Host descontinua plano/free tier | M×M | Migração = copiar `data/`+`.env` (portável ✅) | Guia troca de hospedagem |
| F-44 | Token rotacionado/revogado no Portal | M×M | Loop de login com log genérico (causa engolida, `index.js:88-91`); autorrestart do host pode suspender por abuso (SquareCloud: `ABUSE_REQUESTS` c/ token inválido em loop) | Nenhuma específica hoje | Código (ordem de boot) | P1 (SB-AUTH, Fase 3) |
| F-45 | Disco cheio em **runtime** (escritas contínuas) | B×A | Erros SQLite crus em inglês; jobs falham e retentam; sem alerta proativo de espaço | Logs | Não ensaiado em runtime (backup: E-08) | P1 (Doctor: espaço livre; SB-DB) |

**Leitura:** nenhum P0 novo de código de produto além de F-01/F-02/F-25
(compat/distribuição/persistência). O risco dominante fora do ambiente
controlado é **operacional** (perda de dados por hospedagem/atualização e
confusão de diagnóstico), não corrupção interna — o núcleo (migração, lease,
outbox, recusa honesta) comportou-se bem em todos os ensaios.


---

## Adendo GOV-SIONIX-014

| ID | Falha | Mitigação nova |
| --- | --- | --- |
| F-46 | Segunda instância no mesmo DATA_DIR | Recusa SB-LOCK-001 pré-banco (lock SQLite dedicado); Doctor BLOQUEADO no check 4 |
| F-47 | Restore/migração com bot rodando no destino | Restore recusa sob lock; migração só ocorre dentro do runtime já exclusivo |
| F-48 | Relatório de suporte vazando segredo | Support Report por allowlist positiva + redação; testes com canários |
| F-49 | Exclusão individual atingindo terceiros/guilds | Fora de escopo por desenho: dry-run escopado, motor só em fixtures, compartilhados retidos/anônimizados |

F-17/F-26 rebaixados pelo lock (mesmo DATA_DIR; bancos distintos com mesmo
token seguem fora do alcance — limitação documentada).


---

## Adendo GOV-SIONIX-016

| ID | Falha | Tratamento |
| --- | --- | --- |
| F-50 | Boot sem rede com stdout fechado (pipe) girava em EPIPE+redação | Logger protegido + teto de redação; boot sem rede falha em ~0,4s ou aguarda ocioso |
| F-51 | SIGTERM durante login pendente segurava o shutdown | `destroy` limitado a 5s (ensaio: saída completa ~5s, lock livre) |
| F-52 | Ensaio capaz de alcançar rede externa por engano | Runner oficial recusa boot/register fora de netns (`SB-ISO-001`); suíte verde sem egress |
