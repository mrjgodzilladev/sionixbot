# Atualização (UPDATING)

A regra de ouro: **backup antes, pasta nova depois, rollback se algo der errado.** Nunca atualize por cima da única cópia boa.

## O caminho seguro

1. **Backup verificado** do banco atual ([BACKUP-RESTORE](./BACKUP-RESTORE.md)) — guarde também o `.env` em local privado.
2. **Pare o bot** (Ctrl+C). Migração com o bot rodando é recusada de propósito.
3. **Baixe a versão nova numa pasta nova** e instale as dependências ([INSTALL](./INSTALL.md)).
4. **Traga o `.env` e aponte `DATA_DIR`** (ou copie a pasta de dados) para os dados existentes.
5. **Ensaio sobre uma cópia (obrigatório)** — antes de mexer no banco real, abra uma **cópia** dele com a instalação nova e compare os inventários (`npm run data -- report` na cópia antes/depois da primeira subida). É esse ensaio que prova que as migrações preservam os dados; o Doctor sozinho não migra o banco, então ele não substitui o ensaio. Procedimento completo: §3 do [MIGRATION_GUIDE](../MIGRATION_GUIDE.md).
6. **`npm run doctor`** sobre a instalação nova — ele valida ambiente e código contra o banco.
7. **`npm start`.** Na primeira subida, as migrações do banco rodam transacionalmente; se algo falhar no meio, a transação desfaz e o banco continua no estado anterior.

## Deu errado? Rollback

Pare o bot, volte para a pasta da versão anterior (código + dependências + `.env`) e restaure o backup do passo 1. "Funciona na versão nova" não é desculpa para perder a comunidade da versão antiga.

## Guia completo

Migração assistida 2.1.0 → 3.0.0 (passo a passo, ensaio e rollback registrados): [../MIGRATION_GUIDE.md](../MIGRATION_GUIDE.md) · desinstalar e transferir a administração: [./manutencao/desinstalacao-e-transferencia.md](./manutencao/desinstalacao-e-transferencia.md).
