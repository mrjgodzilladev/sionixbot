# Referência de comandos (39)

Inventário conferido no código da candidata (`loadCommands`, 39 comandos). Forma padrão: **slash** (`/comando`). Os mesmos comandos atendem por **prefixo** (`!comando`) somente quando `ENABLE_PREFIX=1` e a intent de conteúdo estiver ligada no Portal. Permissões exatas aparecem no `/help` do seu servidor (o bot responde conforme o estado real); abaixo, o essencial por categoria.

## Configuração

| Comando | Para que serve |
| --- | --- |
| `/setup` | Assistente de configuração do servidor (módulos, canais, cargos) |
| `/config` | Ver/alterar a configuração da guild (com confirmação de quem pode) |
| `/rolebutton` | Cria painel de cargos por botão (o conjunto de permissões do cargo é aprovado na criação e revalidado a cada uso) |
| `/ticket-painel` | Envia o painel público de abertura de tickets |

## Moderação

| Comando | Para que serve |
| --- | --- |
| `/warn` · `/warns` · `/unwarn` | Aplicar, consultar e remover avisos (com motivo registrado) |
| `/historico` | Ações recentes de moderação (alvo/moderador) |
| `/ban` | Banir com confirmação; se a rede falhar no meio, ele **confirma no Discord** antes de afirmar qualquer coisa |
| `/softban` | Bane e desbane em seguida (limpa mensagens); a recuperação fica agendada e verificada — se algo mudar no meio, vai para revisão manual, nunca desbane às cegas |
| `/tempban` | Ban temporário com desbanimento agendado e verificado (mesma filosofia do softban) |
| `/kick` | Expulsar do servidor |
| `/timeout` | Silenciar temporariamente |
| `/unban` | Desbanir pelo ID |
| `/clear` | Apagar mensagens do canal (respeita limites da API do Discord) |
| `/lock` | Trava o canal para `@everyone` (**preservando** a permissão anterior); destrava com `/lock desativar:true` (slash) ou `!lock unlock` (prefixo) |
| `/slowmode` | Define intervalo entre mensagens no canal |
| `/nuke` | **Indisponível de propósito** — responde que a recriação de canal está desabilitada |

Comandos sensíveis exigem: sua permissão adequada no Discord **e** hierarquia (você e o bot acima do alvo). O bot pede confirmação antes de banir/expulsar e nunca usa *Administrator* como atalho. Resultado externo desconhecido (queda de rede no meio) é tratado com leitura de confirmação + auditoria honesta (`ban-unconfirmed`), nunca com “foi com certeza”.

**Indisponíveis de propósito:** `/snipe` (recuperar mensagens apagadas) e `/nuke` (recriar canal) respondem explicitamente que estão desabilitados. Transcrições automáticas de ticket também estão desligadas (sem política aprovada).

## Social

| Comando | Para que serve |
| --- | --- |
| `/lembrete` · `/cancelarlembrete` | Lembrete por DM em horário escolhido (persistente; sobrevive a reinícios) |
| `/enquete` | Enquete com votos |
| `/sugestao` | Enviar sugestão para votação da comunidade |
| `/afk` | Marcar ausência com motivo |
| `/statsmod` | Suas estatísticas de moderação (30 dias) |
| `/snipe` | **Indisponível de propósito** — responde que a recuperação de mensagens apagadas está desativada |

## Diversão e utilidades

| Comando | Para que serve |
| --- | --- |
| `/giveaway` | Sorteios com fim agendado e sorteio verificável |
| `/sorte` · `/dado` · `/coinflip` · `/8ball` | Sorteios rápidos e brincadeiras |
| `/ping` · `/uptime` · `/botinfo` | Latência, tempo online e ficha do bot |
| `/status` | Diagnóstico operacional (banco, fila, pendências) — detalhes globais só para o operador |
| `/avatar` · `/userinfo` · `/serverinfo` | Consultas de perfil/servidor |
| `/embed` · `/help` | Criar mensagem formatada; ajuda contextual |

## Limitações honestas

- Nenhum comando foi validado contra o Discord real nesta candidata (matriz real NOT_RUN) — a referência acima vem do código e dos testes offline/simulados.
- Comandos com efeitos externos (ban, clear, lock…) são irreversíveis do lado do Discord: desfazer é uma nova ação manual consciente, não um “undo” do bot.
