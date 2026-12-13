# Comandos (COMMANDS)

39 comandos registrados, conferíveis no código com `loadCommands`. A forma padrão é o **comando de barra** (`/comando`); os mesmos comandos atendem por **prefixo** (`!comando`) somente quando `ENABLE_PREFIX=1` e a intent de conteúdo estiver ligada no Portal. Dentro do Discord, `/help` mostra só o que está ligado no seu servidor.

Referência completa (o que cada um faz, permissões e pegadinhas): [./comandos/referencia.md](./comandos/referencia.md) · tutoriais por objetivo: [./comandos/tutoriais.md](./comandos/tutoriais.md).

## Resumo por área

| Área | Comandos |
| --- | --- |
| Configuração | `/setup` · `/config` · `/rolebutton` · `/ticket-painel` |
| Moderação | `/warn` · `/warns` · `/unwarn` · `/historico` · `/ban` · `/softban` · `/tempban` · `/kick` · `/timeout` · `/unban` · `/clear` · `/lock` · `/slowmode` |
| Comunidade | `/giveaway` · `/enquete` · `/sugestao` · `/lembrete` · `/cancelarlembrete` · `/afk` |
| Diversão | `/8ball` · `/coinflip` · `/dado` · `/sorte` |
| Utilitários | `/ping` · `/status` · `/botinfo` · `/serverinfo` · `/userinfo` · `/avatar` · `/uptime` · `/embed` · `/help` · `/statsmod` |

Notas honestas:

- `/nuke` e `/snipe` estão registrados mas **indisponíveis de propósito**: respondem explicando a indisponibilidade. O bot não recria canais nem lê mensagens apagadas.
- Não existe `/unlock` como comando de barra: destrave com `/lock desativar:true` (ou `!lock unlock` no prefixo).
- Banimentos com falha de rede no meio são **conferidos no Discord** antes de o bot afirmar qualquer coisa (`/ban`, `/softban`, `/tempban`) — se ele não conseguir confirmar, ele diz isso e agenda a verificação, em vez de fingir sucesso.
- `/status` mostra o estado real da conexão (incluindo "indisponível" quando não há ping), nunca um número inventado.
