# DISCORD_INTEGRATION_MATRIX — matriz executável da integração real (GOV-SIONIX-009)

Status atual (GOV-017D): **INT-01 PARTIAL, INT-02 PASS, INT-05 PASS,
INT-41A PASS adaptado; demais NOT_RUN** (monoguild; INT-33…40 e INT-41B
deferidos por decisão). Evidências em `GOV-SIONIX-017B-B1-REPORT.md` e
`GOV-SIONIX-017B-B2-REPORT.md` (registros locais do mantenedor). Ambientes: Guild A (funcional) e Guild B (isolamento),
conforme `DISCORD_TEST_ENVIRONMENT.md`. Cada cenário registra: ID, guild,
pré-condições, permissões, ação, esperado, observado, evidência, status.

## Grupo 1 — Infraestrutura

| ID | Cenário | Esperado (resumo) |
| --- | --- | --- |
| INT-01 | Login/gateway `npm start` com env de teste | Bot online; `/status` epêmero coerente |
| INT-02 | Registro de comandos (`commands:register --guild A`) | 39 comandos visíveis só na guild de teste |
| INT-03 | Intents: boot mínimo (só Guilds) | Slash funciona; prefixo orienta à barra sem consumir cooldown |
| INT-04 | `ENABLE_PREFIX=1` + restart | Comandos de prefixo respondem; AutoMod enxerga conteúdo |
| INT-05 | Encerramento SIGTERM/Ctrl+C | Drena jobs/operações, fecha limpo (código 0) |
| INT-06 | Reinicialização | Jobs pendentes retomam por lease; nada duplicado |
| INT-07 | Studio opcional (`ENABLE_STUDIO=1`) | Sobe em loopback; sem Studio o bot segue completo |

## Grupo 2 — Produto

| ID | Cenário | Esperado (resumo) |
| --- | --- | --- |
| INT-08 | `/setup` + `/config ver` | Estado/pendências reais; sem exigir Studio |
| INT-09 | `/config setmodulo` | Alterna módulo; comportamento muda nas duas guilds conforme escopo |
| INT-10 | Ticket completo | Painel → abrir (suporte mencionado) → atender → fechar pelo dono |
| INT-11 | Painéis de cargos | Publicar, clicar entra/sai; revogar permissão suspende o painel |
| INT-12 | Sorteio | Criar/participar/encerrar com vencedores determinísticos |
| INT-13 | Enquetes/sugestões | Votar; sugestão em canal configurado (+thread) |
| INT-14 | Lembrete + AFK | DM no prazo; aviso ao mencionar AFK (com prefixo ligado) |
| INT-15 | `/help` e `/status` | Lista só disponíveis; saúde derivada e escopada |

## Grupo 3 — Moderação (somente contas de teste autorizadas)

| ID | Cenário | Esperado (resumo) |
| --- | --- | --- |
| INT-16 | warn → warns → unwarn | Persistência por guild; total correto |
| INT-17 | histórico | Ações do alvo da guild, só para quem pode |
| INT-18 | timeout | Silencia pelo prazo; expira sozinho |
| INT-19 | kick (conta de teste descartável) | Sai da guild; pode voltar por convite |
| INT-20 | ban + unban (conta de teste) | Banido some; unban restaura acesso |
| INT-21 | softban | Mensagens limpas; usuário consegue voltar (recuperação não-bloqueante) |
| INT-22 | tempban | Ban imediato; **não** desbana sozinho no vencimento (revisão manual) |
| INT-23 | lock/unlock | Tranca restaurando estado anterior ao destrancar (incl. deny prévio) |
| INT-24 | AutoMod | Convite removido só com sucesso confirmado; sem permissão ⇒ DM honesta + log |

## Grupo 4 — Segurança

| ID | Cenário | Esperado (resumo) |
| --- | --- | --- |
| INT-25 | Permissões insuficientes (membro comum) | Negativas verdadeiras, sem efeitos |
| INT-26 | Hierarquia (cargo protegido) | Moderação negada nos dois sentidos (ator e bot) |
| INT-27 | Componente antigo (painel/botão pré-candidata recriado) | Recusa/suspensão explicada, sem mutação |
| INT-28 | Módulo desativado (tickets/sorteios/automod) | Operações novas bloqueadas; existentes concluem |
| INT-29 | Revogação no meio do fluxo | Próxima ação revalidada e negada com mensagem verdadeira |
| INT-30 | Studio: sessão expirada / CSRF / origem | 401/403 corretos; sem sessão persistida |
| INT-31 | OAuth de outra aplicação/conta sem acesso | Callback recusado; guild alheia invisível (404) |
| INT-32 | Diagnósticos restritos | Globais só ao operador; admin de guild só vê a sua guild |

## Grupo 5 — Isolamento multi-guild

| ID | Cenário | Esperado (resumo) |
| --- | --- | --- |
| INT-33 | Config distinta A×B | Alterar A não muda B (comandos, Studio, `/config ver`) |
| INT-34 | Tickets isolados | Ticket aberto numa guild não aparece/não fecha na outra |
| INT-35 | Painéis cruzados | Botão da A clicado na B não concede cargo (ou nem existe lá) |
| INT-36 | Logs por guild | Cada evento vai só ao canal de logs da própria guild |
| INT-37 | Sorteios/participantes | Participar na A não inscreve na B |
| INT-38 | Avisos/histórico | Consultas escopadas por guild (sem vazamento) |
| INT-39 | Jobs por guild | Lembretes/tempbans executam no contexto da guild de origem |
| INT-40 | Studio: troca rápida A→B c/ resposta atrasada | Cliente descarta a resposta antiga (sem vazamento visual) |
| INT-41 | Segunda guild **sem o bot** (criada pelo mantenedor, bot nunca entra) | O bot não lista nem atua nessa guild; o Studio não a oferece. É ausência verificável, **não** execução cross-guild — diferente dos testes sintéticos de isolamento (INT-33…40) |

## Grupo 6 — Resiliência

| ID | Cenário | Esperado (resumo) |
| --- | --- | --- |
| INT-42 | Desconexão/reconexão do gateway | Retoma sem duplicar efeitos pendentes |
| INT-43 | Reinício com job `running` | Lease expira e o job é retomado quando devido |
| INT-44 | Mensagem de sorteio apagada antes do fim | Estado terminal consistente, sem vencedores inventados |
| INT-45 | Canal de sorteio apagado | Idem (terminal, com diagnóstico) |
| INT-46 | Permissão revogada no meio (bot perde apagar) | AutoMod não afirma remoção; log de moderação alertado |
| INT-47 | Falha parcial de ticket (envio inicial falha) | Canal removido ou aviso honesto; sem órfão silencioso |
| INT-48 | Lock/unlock concorrente (2 moderadores de teste) | Estado final consistente ou recuperável por 1 unlock |
| INT-49 | Falha de auditoria (banco indisponível induzido só no teste) | Ação real relatada com verdade; registro em outbox e replay posterior |
| INT-50 | Apagar canal com ticket aberto | Próxima abertura reconcilia o registro (canal ausente confirmado) |

> Cenários destrutivos/difíceis de reproduzir com segurança no Discord real
> (ex.: crash entre escrita do outbox, SIGKILL em janelas estreitas) permanecem
> cobertos por adaptadores sintéticos e identificados como tal — não executar
> improvisos contra guilds reais.

## Registro obrigatório (preencher ao executar)

`ID | Guild | Pré-condições | Permissões | Ação | Esperado | Observado | Evidência (arquivo local) | Status`

Status inicial de todos: **NOT_RUN**. Nenhum cenário é dado como aprovado sem
execução evidenciada em ambiente de teste autorizado.

## Classificação GOV-SIONIX-010 (fonte: qa-engine/scenarios.js)

| ID | Classe | Executor sintético no QA Engine |
| --- | --- | --- |
| INT-01 | Real automatizável | — |
| INT-02 | Real automatizável | — |
| INT-03 | Sintético local | — (contrato SYN-INTENTS; boot real aguarda ambiente) |
| INT-04 | Real automatizável | — |
| INT-05 | Real automatizável | — |
| INT-06 | Sintético local | — |
| INT-07 | Real automatizável | — |
| INT-08 | Sintético local | — |
| INT-09 | Sintético local | — |
| INT-10 | Sintético local | — |
| INT-11 | Sintético local | — |
| INT-12 | Sintético local | — |
| INT-13 | Sintético local | — |
| INT-14 | Sintético local | — |
| INT-15 | Sintético local | — |
| INT-16 | Sintético local | — |
| INT-17 | Sintético local | — |
| INT-18 | Sintético local | — |
| INT-19 | Sintético local | — |
| INT-20 | Sintético local | — |
| INT-21 | Sintético local | — |
| INT-22 | Sintético local | — |
| INT-23 | Sintético local | sim (store lock_state) |
| INT-24 | Sintético local | — |
| INT-25 | Sintético local | — |
| INT-26 | Sintético local | sim (hierarquia) |
| INT-27 | Sintético local | — |
| INT-28 | Sintético local | — |
| INT-29 | Sintético local | sim (overwrite) |
| INT-30 | Sintético local | — |
| INT-31 | Sintético local | — |
| INT-32 | Sintético local | — |
| INT-33 | Sintético local | sim (settings) |
| INT-34 | Sintético local | sim (tickets) |
| INT-35 | Sintético local | — |
| INT-36 | Sintético local | — |
| INT-37 | Sintético local | — |
| INT-38 | Sintético local | sim (warns) |
| INT-39 | Sintético local | sim (jobs) |
| INT-40 | Sintético local | — |
| INT-41 | Real automatizável | — |
| INT-42 | Sintético local | — |
| INT-43 | Sintético local | sim (lease) |
| INT-44 | Sintético local | — |
| INT-45 | Sintético local | — |
| INT-46 | Sintético local | sim (injeção de falha) |
| INT-47 | Sintético local | — |
| INT-48 | Sintético local | — |
| INT-49 | Sintético local | sim (outbox/replay) |
| INT-50 | Sintético local | — |
