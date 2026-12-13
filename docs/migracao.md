# Migração e recuperação — atalho

O procedimento completo e canônico de atualização, migração (incl. da 2.1.0),
backup e rollback vive em **[MIGRATION_GUIDE.md](../MIGRATION_GUIDE.md)**.
Este arquivo é mantido apenas para preservar links existentes.

Resumo em três linhas:

1. Pare o bot, faça backup verificado (a CLI nova também lê bancos legados parados).
2. Ensaie a migração sobre uma **cópia** e compare o inventário.
3. Só então troque — e lembre: restaurar banco não desfaz ações no Discord.
