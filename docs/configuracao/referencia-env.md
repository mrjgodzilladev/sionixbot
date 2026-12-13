# Referência de configuração (`.env`)

Fonte da verdade: o código (`src/`) e o `.env.example` do repositório. Nada aqui foi inventado — se uma variável não está nesta tabela, ela não existe nesta versão.

> O `.env` é um arquivo de texto privado na raiz da instalação. Editar valores exige **reiniciar o bot** (quase tudo é lido na inicialização). Nunca compartilhe o arquivo nem cole valores em issues/capturas.

| Variável | Obrigatória | Padrão | O que é / formato | Erro comum |
| --- | --- | --- | --- | --- |
| `DISCORD_TOKEN` | Sim | — | Token do bot (segredo). Sem espaços nas pontas. | Placeholder do exemplo esquecido → recusa clara no boot |
| `DISCORD_APPLICATION_ID` | Para registrar comandos | — | ID numérico (17–20 dígitos) da aplicação | Divergir do `--app` no registro (o register recusa) |
| `GUILD_ID` | Para registro/importação | — | ID numérico do servidor principal | Não é o ID do canal nem o seu ID de usuário |
| `DATA_DIR` | Não | `<raiz>/data` | Pasta persistente (banco + outbox). Relativo = relativo à raiz do projeto, **não** ao terminal. Vazio = erro explícito. | Volume não montado → guarda recusa se houver banco no padrão |
| `SIONIX_ALLOW_EMPTY_DATA_DIR` | Não | `0` | `1` permite instalação nova intencional num `DATA_DIR` vazio mesmo havendo banco no padrão | Deixar ligado sem querer (desligue após criar) |
| `ENABLE_PREFIX` | Não | `0` | `1` liga comandos de texto (`!ping`) — exige intents `GuildMessages`+`MessageContent` (*MESSAGE CONTENT INTENT* no Portal) | Flag sem intent derruba a conexão; intent sem flag é só exposição desnecessária |
| `ENABLE_GREETINGS` | Não | `0` | `1` liga boas-vindas — exige intent `GuildMembers` (*SERVER MEMBERS INTENT* no Portal) | Idem |
| `IMPORT_LEGACY_CONFIG` | Não | `0` | `1` importa `config.json` legado uma vez (exige `GUILD_ID` válido) | Deixar ligado após importar (desligue em seguida) |
| `ENABLE_STUDIO` | Não | `0` | `1` liga o painel web no mesmo processo (loopback) | Esperar acesso público sem proxy/OAuth configurado |
| `STUDIO_PORT` | Não | `3840` | Porta do Studio (só loopback por padrão) | Porta ocupada derruba o boot inteiro (libere ou troque) |
| `STUDIO_ORIGIN` | Se Studio | `http://127.0.0.1:3840` | Origem pública do Studio; o Redirect URI do OAuth precisa bater exatamente | Origem http pública exposta — use https atrás de proxy |
| `STUDIO_CLIENT_ID` | Se Studio | — | Client ID OAuth2 da aplicação (não é segredo, mas trate como dado da instalação) | Confundir com Application ID de outra aplicação |
| `STUDIO_CLIENT_SECRET` | Se Studio | — | Segredo OAuth2 (segredo, como token) | Compartilhar em issue/captura |
| `STUDIO_OPERATOR_ID` | Não | vazio | Seu ID de usuário Discord para ver globais no `/status`/Studio | Esperar visões globais sem ser o operador (proteção por desenho) |
| `AUDIT_OUTBOX_PATH` | Não | `<DATA_DIR>/audit-outbox.jsonl` | Caminho explícito do outbox de auditoria | **Compartilhar entre instalações** (mistura auditorias) — prefira o padrão |
| `DEBUG` | Não | não | `true` liga logs de debug do logger | Deixar ligado em produção (ruído/pistas desnecessárias) |

## Mudou a configuração, e agora?

1. Salve o `.env`, reinicie o bot (Ctrl+C/SIGTERM e inicie de novo — com a trava de instância, o antigo libera ao sair).
2. Rode `npm run doctor` se algo falhar: ele aponta a variável/problema sem imprimir valores.
3. Mudanças **dentro do Discord** (`/setup`, `/config`) valem na hora por servidor e ficam no banco — o `.env` é só o cofre de credenciais e interruptores. Não misture os dois.

## O que NÃO está aqui (de propósito)

Não existem variáveis para trocar a versão do produto, ligar transcrições ou reativar funcionalidades suspensas (`snipe`, `nuke`, sanções automáticas) — elas não têm interruptor porque estão desligadas no código.
