# Arquitetura

O processo Node carrega os comandos e eventos legados do build `dist/`. Contratos de entrada e decisões de autorização em `src/core/*.ts` são checados estritamente. A migração de JS continua por módulo.

Cada entrada de configuração pertence a um `guild_id`. O SQLite usa WAL e migrações em transações. Painéis, tickets, enquetes, sugestões e sorteios conferem a comunidade e o objeto Discord consultado. O arquivo legado só é lido durante importação explicitamente habilitada.

Uma instância do bot consome a fila SQLite com uma operação externa por vez. O claim é transacional e tem lease. Claims vencidos são retomados após reinicialização. A fila mantém estados pendente, em execução, concluído, cancelado e com falha. São até cinco tentativas, com espera progressiva para falhas temporárias. A cota é de 500 tarefas ativas por servidor e 5.000 por instalação para novos agendamentos.

A API Discord pode aceitar uma DM e perder a resposta. Uma repetição pode entregar outra DM. O sorteio recalcula o mesmo resultado e edita a mensagem vinculada. O tempban confere uma marca exclusiva no motivo do ban atual. Discord não oferece desbanimento condicional, então uma sanção alterada entre essa verificação e a execução ainda pode disputar a ação. Em comunidades que exigem aprovação humana em toda expiração, use ban normal e revisão manual.

O tamanho do arquivo principal é limitado a 256 MiB. O alvo de retenção do WAL é aplicado após checkpoint e o arquivo pode crescer enquanto houver leitores ativos. Mantenha monitoramento de disco e backup regular.

[Node SQLite](https://nodejs.org/api/sqlite.html) · [SQLite Backup API](https://www.sqlite.org/backup.html)

## Studio V2

O bot carrega o adaptador web sob demanda. O núcleo e a API usam o mesmo SQLite e o mesmo contrato de configuração. Demo e produção têm pontos de entrada separados. O loop operacional tem um job ativo por vez e drena antes do fechamento do banco. Veja o [ADR](ADR-V2.md).
