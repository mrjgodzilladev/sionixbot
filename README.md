<div align="center">

# 🌀 SionixBot

**Um bot de Discord para cuidar da sua comunidade — moderação, tickets, sorteios e organização, em português, no seu próprio servidor.**

[![CI](https://github.com/mrjgodzilladev/sionixbot/actions/workflows/ci.yml/badge.svg)](https://github.com/mrjgodzilladev/sionixbot/actions/workflows/ci.yml)
[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-green.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.18%2B_%7C_24.x_%7C_26.13.1%2B-brightgreen.svg)](https://nodejs.org/)

</div>

Todo mundo merece ter um bot próprio no Discord. O SionixBot nasceu dessa ideia: um projeto leve, em português brasileiro, que você baixa, instala no seu computador ou servidor e mantém por conta própria — sem serviço pago obrigatório e sem precisar saber programar para começar.

**Índice:** [O que é](#o-que-é-o-sionixbot) · [O que ele oferece](#o-que-ele-oferece) · [Para quem](#para-quem-foi-feito) · [Requisitos](#requisitos) · [Instalação rápida](#instalação-rápida-em-7-passos) · [Comandos](#comandos) · [Hospedagem](#como-hospedar) · [Personalizar e criar comandos](#personalizar-e-usar-como-base) · [Documentação](#documentação-completa) · [Limitações](#limitações-conhecidas-e-avisos) · [Contribuir](#como-contribuir) · [Licença](#licença)

## O que é o SionixBot

Um **bot auto-hospedado**: você roda o programa na sua máquina ou numa VPS, ele entra no seu servidor do Discord com a aplicação que você criou para isso e passa a executar comandos (`/ping`, `/warn`, `/setup`...) naquele servidor.

Os dados que o bot precisa lembrar — avisos, configurações, lembretes, sorteios — ficam numa **base SQLite** (um único arquivo, `sionix.db`) na sua própria pasta de dados. Nada de banco de dados pago ou serviço externo obrigatório. Ele também **não coleta o conteúdo das suas mensagens**: mensagens apagadas ou editadas não são lidas nem guardadas, e as transcrições de tickets ficam desligadas.

A versão atual é a **3.0.0 (candidata)**, integrada à branch `main` e em **Beta privado** (operadores nomeados, decisão G-20). Ainda não há release pública com tag — se você baixar daqui, está pegando a candidata em testes controlados, não uma edição final. A integração real com o Discord foi validada **parcialmente** em laboratório (ver [limitações](#limitações-conhecidas-e-avisos)).

## O que ele oferece

| Área | O que vem pronto |
| --- | --- |
| **Atendimento** | Tickets privados com painel por botão e política única de fechamento (dono do ticket ou equipe de suporte) |
| **Moderação** | Avisos com motivo e histórico, ban/softban/tempban com confirmação honesta (inclusive quando a rede falha no meio), kick, timeout, limpeza de mensagens, canal travado preservando as permissões originais, modo lento |
| **Comunidade** | Sorteios com vencimento agendado, enquetes, sugestões votáveis, lembretes por DM, AFK, boas-vindas (opcionais) |
| **Organização** | Cargos por botão com aprovação, configuração por servidor pelo `/setup`, diagnóstico pelo `/status` (que mostra o estado real da conexão, nunca um número inventado) |
| **Studio (opcional)** | Painel web para configurar o servidor pelo navegador — desligado por padrão, roda só no seu computador (`127.0.0.1`) e herda as permissões do Discord. Sem ele, o bot funciona igual |
| **Operação** | `Doctor` offline que confere a instalação sem alterar seus dados, backup e restauração verificados, executor administrativo de privacidade (uso do operador, sob demanda) e planejador de retenção **somente leitura** |

## Para quem foi feito

- **Quem nunca programou:** o [LEIA-ME.txt](./LEIA-ME.txt) é um tutorial passo a passo, do "o que é um token?" até o primeiro comando funcionando.
- **Quem administra uma comunidade:** você instala, configura pelo `/setup` e mantém — com backup, atualização assistida e recuperação documentadas.
- **Quem desenvolve:** a arquitetura é simples (Node.js + discord.js + SQLite), os testes rodam offline e há um [exemplo de comando funcionando](./examples/comando-abracar.js) para copiar e adaptar. Veja [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md).

## Requisitos

- **Node.js** 22.18.x, 24.x (testado também no 24.0.0) ou 26.13.1+ — outros intervalos são recusados na inicialização, com mensagem clara. Confira com `node -v`.
- **Git** (só para instalar pelo código-fonte).
- Uma **conta no Discord** com permissão de administrar o servidor onde o bot vai entrar.
- Espaço em disco para a pasta de dados (o banco cresce com o uso; limite interno de 256 MiB com margem documentada).
- Opcional: um servidor Linux/VPS 24h, se você não quiser manter o bot no PC ligado. Não é obrigatório.

Dependências de produção: **apenas duas** (`discord.js` e `dotenv`). O resto é ferramenta de desenvolvimento.

## Instalação rápida (em 7 passos)

> Tutorial completo, pensado para quem nunca criou um bot: **[LEIA-ME.txt](./LEIA-ME.txt)**. Esta é a versão resumida.

1. **Instale o Node.js** (uma das versões acima) em https://nodejs.org e confira com `node -v`.
2. **Baixe o projeto** — pacote de produção ou código-fonte (ver [docs/INSTALL.md](./docs/INSTALL.md)) — e entre na pasta dele no terminal. Instale as dependências:
   - Pacote de produção: `npm ci --omit=dev --ignore-scripts`
   - Código-fonte: `npm ci --ignore-scripts`
3. **Crie a aplicação no Discord** em https://discord.com/developers/applications: nome, token do bot, convite ao seu servidor com as permissões mínimas. Passo a passo ilustrado em texto: [docs/inicio/02-guia-discord.md](./docs/inicio/02-guia-discord.md).
4. **Copie `.env.example` para `.env`** e preencha `DISCORD_TOKEN`, `DISCORD_APPLICATION_ID` e `GUILD_ID`. O token é a chave do bot: não compartilhe, não publique, não versione.
5. **Rode o diagnóstico:** `npm run doctor` — ele confere Node, token, pasta de dados e banco **sem entrar no Discord e sem alterar seus dados**. Siga as correções que ele apontar.
6. **Registre os comandos** no seu servidor: `npm run commands:register -- --guild SEU_ID --app ID_DA_APLICACAO` (os IDs são os mesmos do `.env`).
7. **Inicie:** `npm start`. No Discord, rode `/setup` uma vez, teste `/ping` e faça seu primeiro backup ([docs/BACKUP-RESTORE.md](./docs/BACKUP-RESTORE.md)).

## Comandos

39 comandos registrados. A lista completa, com o que cada um faz e suas permissões, está em [docs/COMMANDS.md](./docs/COMMANDS.md) (e no `/help` dentro do seu servidor).

- **Configuração:** `/setup` · `/config` · `/rolebutton` · `/ticket-painel`
- **Moderação:** `/warn` · `/warns` · `/unwarn` · `/historico` · `/ban` · `/softban` · `/tempban` · `/kick` · `/timeout` · `/unban` · `/clear` · `/lock` · `/slowmode`
- **Comunidade e diversão:** `/giveaway` · `/enquete` · `/sugestao` · `/lembrete` · `/cancelarlembrete` · `/afk` · `/8ball` · `/coinflip` · `/dado` · `/sorte`
- **Utilitários:** `/ping` · `/status` · `/botinfo` · `/serverinfo` · `/userinfo` · `/avatar` · `/uptime` · `/embed` · `/help` · `/statsmod`

`/nuke` e `/snipe` aparecem no menu, mas estão **indisponíveis de propósito** (respondem explicando que a função está desligada) — nada de comando que apaga canal ou lê mensagem apagada escondido.

Por padrão tudo é **comando de barra** (`/comando`). Os comandos por prefixo (`!comando`) só funcionam se você ligar `ENABLE_PREFIX=1` no `.env` e autorizar a leitura de conteúdo de mensagens no Portal (recurso opcional, explicado no tutorial).

## Studio (painel web, opcional)

Com `ENABLE_STUDIO=1`, o bot sobe um painel de configuração no endereço local `http://127.0.0.1:3840`. Ele **não** fica exposto à internet, entra com a sua conta do Discord (OAuth) e só mostra os servidores onde você tem permissão de administrar. Por padrão ele fica **desligado**, e a validação com OAuth real ainda está pendente (gate G-13) — ligue só depois de ler o [manual do Studio](./docs/studio/manual.md).

![Studio no computador](./docs/assets/studio-desktop.png)

![Studio no celular](./docs/assets/studio-mobile.png)

## Como hospedar

O caminho ensaiado e documentado é: **seu computador com Linux** ou uma **máquina Linux/VPS** com Node.js nas versões acima, disco persistente para a pasta de dados e um gerenciador de serviços (ex.: systemd) reiniciando o processo. Windows e macOS **não foram ensaiados** — o programa é JavaScript puro e deve funcionar neles, mas não anunciamos suporte formal até haver ensaio. Docker/Podman também têm receita validada. O passo a passo está em [docs/HOSTING.md](./docs/HOSTING.md).

## Personalizar e usar como base

- **Pelo Discord:** `/setup` e `/config` ajustam módulos, canais e cargos de cada servidor (ficam salvos no banco, por servidor).
- **Pelo `.env`:** recursos opcionais (prefixo, boas-vindas, Studio), pasta de dados (`DATA_DIR`) e IDs. Tabela completa: [docs/CONFIGURATION.md](./docs/CONFIGURATION.md).
- **Como base para o seu bot:** copie o [exemplo de comando](./examples/comando-abracar.js), leia a [arquitetura](./docs/ARCHITECTURE.md) e o [guia de desenvolvimento](./docs/DEVELOPMENT.md). A estrutura (`src/commands`, `src/core`, `src/modules`, `src/web`) foi feita para você achar cada coisa rápido e não precisar mexer em dez arquivos para mudar uma.

## Documentação completa

Índice geral: [Knowledge Center](./docs/README.md). Portas de entrada por assunto:

- **Primeiros passos:** [QUICKSTART](./docs/QUICKSTART.md) · [INSTALL](./docs/INSTALL.md) · [tutorial completo em texto puro](./LEIA-ME.txt)
- **Operação:** [HOSTING](./docs/HOSTING.md) · [CONFIGURATION](./docs/CONFIGURATION.md) · [UPDATING](./docs/UPDATING.md) · [BACKUP-RESTORE](./docs/BACKUP-RESTORE.md) · [TROUBLESHOOTING](./docs/TROUBLESHOOTING.md)
- **Desenvolvimento:** [ARCHITECTURE](./docs/ARCHITECTURE.md) · [DEVELOPMENT](./docs/DEVELOPMENT.md) · [COMMANDS](./docs/COMMANDS.md) · [CONTRIBUTING](./CONTRIBUTING.md)
- **Segurança:** [SECURITY](./SECURITY.md) · [privacidade](./docs/privacidade/dados-pessoais.md) · [perguntas frequentes](./docs/suporte/faq.md)

## Limitações conhecidas e avisos

- **Integração real parcial:** os testes ao vivo no Discord cobriram uma parte do uso (boot, registro de comandos, desligamento e comandos principais em um servidor de laboratório). O cenário INT-01 está **PARTIAL** e a maioria dos demais segue **NOT_RUN** — o Beta é privado justamente por isso. Não tratamos teste simulado como teste real.
- **Studio real pendente:** o painel foi provado em demonstração local; o login real via OAuth ainda não foi validado (G-13). Mantenha-o desligado até essa etapa.
- **Sem release pública ainda:** a 3.0.0 é candidata/Beta privado; não há tag nem download "final" publicado (G-18).
- **Histórico antigo:** objetos inalcançáveis de um incidente de vazamento em 2026 aguardam expurgo pelo suporte do GitHub (SEC-HIST-01R, aberto). Detalhes em [SECURITY](./SECURITY.md). **Nunca** coloque um token real em issue, print ou commit.
- **Permissões:** nunca dê **Administrator** ao bot. Use o menor conjunto necessário para os recursos que você liga ([docs/permissoes.md](./docs/permissoes.md)).

## Como contribuir

Leia [CONTRIBUTING.md](./CONTRIBUTING.md): código em português nos textos voltados ao usuário, testes offline obrigatórios para mudança de comportamento, dados sempre fictícios nos testes e **nenhuma credencial real** em nenhum lugar. Mudanças por versão ficam no [CHANGELOG](./CHANGELOG.md).

## Licença

MIT — veja [LICENSE](./LICENSE). Autor: **MrJGodzilla**.

---

<div align="center">

*Fazer o necessário, fazer bem feito e consumir o mínimo de recursos possível.*

</div>
