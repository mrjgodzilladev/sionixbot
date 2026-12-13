# Changelog

## Não lançado — candidata 3.0.0 em desenvolvimento

Qualidade, organização e distribuição (GOV-018):

- `/tempban` agora confirma no Discord quando a chamada de banimento falha no meio (mesmo padrão do `/softban`): banido confirmado segue o fluxo com a revisão agendada; não banido cancela com erro honesto; falha dupla de rede mantém a revisão e registra auditoria "não confirmado" em vez de fingir sucesso.
- O registro de comandos no Discord passa a **remover comandos obsoletos** da guild (antes, um comando renomeado/removido persistia órfão no servidor para sempre).
- README refeito como porta de entrada (requisitos, instalação rápida, comandos, limites honestos), `LEIA-ME.txt` reescrito como tutorial completo do zero, etapa a etapa, sem prometer ambientes não ensaiados, dez guias de entrada em `docs/` (QUICKSTART, INSTALL, HOSTING, CONFIGURATION, COMMANDS, DEVELOPMENT, ARCHITECTURE, TROUBLESHOOTING, UPDATING, BACKUP-RESTORE) e um exemplo de comando público mantido por teste (`examples/comando-abracar.js`).
- Removidos módulos órfãos sem nenhum chamador (`transcript`, cache de mensagens apagadas) — o comportamento de não coletar conteúdo de mensagens apagadas/editadas permanece.
- Nota de proveniência do pacote de produção agora reflete a realidade da árvore (limpa ou suja) em vez de afirmar sujeira fixa.

Trabalho contínuo de estabilização e experiência (Fases 1–3 da iniciativa Quality & Experience), ainda sem release:

- Correções críticas: autorização e notificações de tickets, unicidade de ticket aberto, módulos respeitados em todos os pontos de entrada, sorteios com estados terminais consistentes, auditoria de moderação recuperável (outbox idempotente), softban recuperável, encerramento ordenado com drenagem e AutoMod sem falsas confirmações.
- Integridade: diagnóstico de capacidade/integridade, backup com identidade por era do schema, restauração endurecida, permissões de diretório seguras.
- Experiência: `/status` diagnóstico de verdade, `/setup` e `/help` com estado real, Studio com grupos de configuração e estados de saúde, identidade visual tokenizada (claro/escuro, foco visível, movimento reduzido).

## 3.0.0 — Community Management Core V1

- Compilação incremental TypeScript e testes locais sem token.
- Painéis de cargo registrados, revalidação de moderação e política de fechamento de tickets.
- Configuração por servidor, SQLite nativa, migrações, backup e restauração.
- Agendamento persistente de lembretes, sorteios e tempbans novos.
- Registro explícito de comandos. Snipe, nuke e transcrição automática desativados.
- Node.js 26.13.1 como runtime de referência.

## 2.1.0

Versão legada preservada no histórico do repositório.

## V2 do Studio — desenvolvimento local

- Dashboard opcional, demo descartável, OAuth Discord e configuração visual com revisão.
- Fila adaptativa, expiração de tempban para revisão manual e novo ciclo de aprovação dos painéis de cargo.
- Consultas de operação, moderação e atendimento, testes HTTP e de navegador.
