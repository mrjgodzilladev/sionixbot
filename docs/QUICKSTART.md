# Comece aqui (QUICKSTART)

> Resumo de 7 passos para colocar o SionixBot no ar. Se você nunca mexeu com um bot, siga o tutorial completo em [../LEIA-ME.txt](../LEIA-ME.txt) — ele explica cada termo na primeira vez que aparece.

1. **Instale o Node.js** 22.18.x, 24.x ou 26.13.1+ em https://nodejs.org e confira com `node -v`.
2. **Baixe o projeto** (pacote de produção ou código-fonte — [INSTALL](./INSTALL.md)) e abra a pasta dele no terminal.
3. **Crie a aplicação no Discord** (token, convite ao servidor com permissões mínimas): passo a passo em [./inicio/02-guia-discord.md](./inicio/02-guia-discord.md).
4. **Copie `.env.example` para `.env`** e preencha `DISCORD_TOKEN`, `DISCORD_APPLICATION_ID` e `GUILD_ID`. O token é a chave do bot: não compartilhe.
5. **Instale as dependências:** `npm ci --ignore-scripts` (código-fonte) ou `npm ci --omit=dev --ignore-scripts` (pacote de produção).
6. **Diagnóstico:** `npm run doctor` — confere tudo offline, sem alterar seus dados. Corrija o que ele apontar.
7. **Registre e inicie:** `npm run commands:register -- --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO` e depois `npm start`. No Discord: `/setup` uma vez, teste `/ping`, faça o primeiro backup ([BACKUP-RESTORE](./BACKUP-RESTORE.md)).

Conceitos em linguagem simples antes de começar: [./inicio/01-comecar-do-zero.md](./inicio/01-comecar-do-zero.md) · glossário: [./inicio/glossario.md](./inicio/glossario.md).
