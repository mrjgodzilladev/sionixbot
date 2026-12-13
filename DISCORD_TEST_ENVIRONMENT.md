# DISCORD_TEST_ENVIRONMENT — preparação das duas guilds descartáveis (GOV-SIONIX-009)

> Preparação **documental**. Nenhuma aplicação/guild foi criada, nenhum bot foi
> iniciado e nenhum comando foi registrado remotamente nesta etapa.
> Execução da matriz aguarda autorização específica (Etapa J).

## Princípios

- Aplicação Discord **exclusiva de teste** (separada de qualquer produção).
- Duas guilds descartáveis: **SionixBot QA — Guild A** (funcional) e
  **SionixBot QA — Guild B** (isolamento). Nomes são sugestões organizacionais.
- Contas de teste do mantenedor apenas: principal (dono/admin), moderador,
  suporte, membro comum. **Nunca** usuários reais como alvos de punição.
- Uma única instância do bot de teste atende as duas guilds (banco
  guild-scoped) — é exatamente o isolamento que se quer provar. Banco de
  teste exclusivo em `data/` da instalação de teste; nunca reutilizar banco,
  token, sessões, outbox ou backups de produção.

## Guild A — validação funcional (estrutura proposta)

**Categorias/canais**

| Canal | Uso nos cenários |
| --- | --- |
| `#config` | `/setup`, `/config` (comandos administrativos) |
| `Atendimento` (categoria) + `#painel-tickets` | painel de tickets |
| `#logs-mod` (logs do bot) | canal de logs de moderação/alertas operacionais |
| `#moderação` | moderação (warn/timeout/etc.), lock/slowmode |
| `#sorteios` | `/giveaway criar`, botão participar |
| `#sugestões` | `/sugestao` |
| `#enquetes` | `/enquete` |
| `#automação` | lembretes/AFK/prefixo |
| `#boas-vindas` | welcome (com intent+flag) |
| `#testes-falha` | canais descartáveis p/ deleções e falhas |

**Cargos (hierarquia do bot acima dos cargos moderáveis de teste)**

| Cargo | Permissões-chave | Uso |
| --- | --- | --- |
| Bot (cargo do SionixBot QA) | Ver Canal, Enviar, EmbedLinks, Ler Histórico, Gerenciar Canais, Gerenciar Cargos, Gerenciar Mensagens, Banir, Expulsar, Castigar, Gerenciar Eventos — **sem Administrator** | execução |
| Administração de teste | Gerenciar Servidor, Gerenciar Canais, Gerenciar Cargos | dono/conta principal |
| Moderação de teste | Castigar, Banir, Expulsar, Gerenciar Mensagens | cenários de moderação |
| Suporte de teste | Gerenciar Canais (p/ fechar tickets) | atendimento |
| Membro de teste | base | abrir ticket, votar, participar |
| Cargo atribuível | nenhuma especial | painel de cargos (botão) |
| Cargo protegido | — (cargo alto de teste) | hierarquia: moderação deve ser negada |
| Cargo permissões limitadas | sem Ver Canal em `#logs-mod` | isolamento de leitura |

## Guild B — isolamento (estrutura reduzida)

`#config`, categoria `Atendimento` + `#painel-isolamento`, `#logs-b`, cargos
`Admin B`, `Suporte B`, `Membro B` (IDs e nomes distintos dos da A), painel de
cargos próprio (**cargo atribuível B ≠ cargo da A**), configurações distintas
(prefixo, canais, módulos — ex.: sorteios desligado na B para provar escopo).

Objetivo: provar que nada da A (config, tickets, painéis, logs, sorteios,
avisos, jobs, diagnóstico) aparece ou atua na B e vice-versa.

## Variáveis de ambiente exatas (`.env.example` atual)

Configurar **somente no `.env` local** da instalação de teste (nunca enviar
valores por chat/relatório; nunca versionar):

| Variável | Valor na preparação |
| --- | --- |
| `DISCORD_TOKEN` | token da aplicação de teste (só local) |
| `DISCORD_APPLICATION_ID` | ID da aplicação de teste |
| `GUILD_ID` | guild de teste **primária** (A), usada no registro de comandos |
| `ENABLE_PREFIX` | `0` inicialmente; `1` só nos cenários de prefixo (requer restart) |
| `ENABLE_GREETINGS` | `0`; `1` só no cenário de boas-vindas (requer restart) |
| `IMPORT_LEGACY_CONFIG` | `0` (não usar na instalação de teste nova) |
| `DEBUG` | `false` (logs de diagnóstico sem ruído desnecessário) |
| `ENABLE_STUDIO` | `0` inicialmente; `1` somente nos cenários de Studio/OAuth |
| `STUDIO_PORT` / `STUDIO_ORIGIN` | porta/origem locais do Studio de teste (ex.: `3840` / `http://127.0.0.1:3840`) |
| `STUDIO_CLIENT_ID` / `STUDIO_CLIENT_SECRET` | credenciais OAuth da aplicação de teste (só locais) |
| `STUDIO_OPERATOR_ID` | ID da conta principal de teste do mantenedor (operador da instalação) |

**Redirect URI do OAuth (Developer Portal → OAuth2 → Redirects):**
`<STUDIO_ORIGIN>/auth/callback` — exatamente a origem configurada acima.

## Intents por cenário (mínimas necessárias)

| Recurso | Intent privilegiada | Flag de ambiente |
| --- | --- | --- |
| Base (slash, tickets, moderação por barra) | nenhuma (só Guilds) | — |
| Comandos por prefixo, AutoMod por texto, avisos de AFK | Message Content (+ Guild Messages) | `ENABLE_PREFIX=1` |
| Boas-vindas/despedidas a membros | Guild Members | `ENABLE_GREETINGS=1` |
| Presence | **nenhuma** (não ligar) | — |

## Separação de ambientes (garantias a conferir antes de executar)

- `.env` de teste em instalação separada; `data/` novo e vazio (banco criado
  pelo boot de teste); nenhum arquivo copiado de instalação real.
- Logs/outbox/backups do teste ficam só na instalação de teste.
- Registrar comandos **somente** com `--guild <GUILD_A>` (e repetir o pareamento
  para a B apenas nos cenários de isolamento autorizados).
- Encerramento: parar o bot, remover o bot das duas guilds, excluir guilds/
  canais de teste, rotacionar o token da aplicação de teste se ele tiver
  sido exposto em qualquer evidência.

## Estado

Preparação documental concluída. Criação real das guilds, registro de
comandos e início do bot: **aguardam autorização específica de execução**.
