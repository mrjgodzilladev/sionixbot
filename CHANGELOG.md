# Changelog

## Não lançado — candidata 3.0.0 em desenvolvimento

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
