# Configuração

A versão de referência no CachyOS usa Node.js 26.13.1 e npm 12.2.3. Partindo da raiz do pacote extraído:

```bash
node -v
npm -v
npm ci --ignore-scripts
install -m 600 .env.example .env
nano .env
npm run typecheck
npm test
```

Use o comando `install` para preparar uma instalação nova. Em uma atualização, preserve o `.env` existente.

Defina `DISCORD_TOKEN`, `DISCORD_APPLICATION_ID` e `GUILD_ID`. Os IDs de aplicação e servidor limitam o registro manual. Para cadastrar outro servidor, ajuste o ID autorizado no ambiente administrativo e repita o registro para esse servidor.

```bash
npm run commands:register -- --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO
npm start
```

Abra `/setup`. Configure logs com `/config setlogs`, equipe com `/config setticket`, sugestões com `/config setsugestoes` e boas-vindas com `/config setwelcome`. Consulte o resultado em `/config ver`. Alterações se aplicam nas próximas interações. O prefixo e as notificações de AFK por mensagem exigem `ENABLE_PREFIX=1`. Boas-vindas e despedidas exigem `ENABLE_GREETINGS=1`.

Hospede em um usuário sem privilégios com acesso de escrita ao diretório `data/`. Use um supervisor capaz de encaminhar SIGTERM e preserve o volume SQLite entre reinicializações. A instalação de referência utiliza apenas uma instância por banco. Uma hospedagem grátis pode suspender a instância ou apagar o disco. A compatibilidade depende do provedor.

## Studio

`ENABLE_STUDIO=1` carrega o painel. `STUDIO_PORT` escolhe a porta local e `STUDIO_ORIGIN` fixa a origem esperada. `STUDIO_CLIENT_ID` e `STUDIO_CLIENT_SECRET` pertencem à aplicação do bot. Consulte [autenticação](autenticacao.md) antes de habilitar. O comando `npm run demo` funciona sem essas credenciais.
