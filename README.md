 <div align="center">

# 🌀 SionixBot — Community Management Core

**O bot de Discord open-source para quem nunca programou na vida.**

[![Versão](https://img.shields.io/badge/vers%C3%A3o-3.0.0-blue.svg)](#)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-v26-brightgreen.svg)](https://nodejs.org/)

</div>

---

## E aí, beleza? 👋

O **SionixBot** nasceu de uma ideia simples: **todo mundo merece ter um bot próprio no Discord.**

Muita gente quer um bot com moderação, tickets, sorteios e várias outras coisas, mas não sabe programar ou não tem dinheiro para contratar alguém.

Foi pensando nisso que comecei a desenvolver o SionixBot. A ideia é deixar tudo mais fácil, até para quem nunca escreveu uma linha de código.

Quero que você consiga baixar o projeto, configurar seu bot e colocar ele para funcionar sem precisar quebrar a cabeça com um monte de código complicado.

## ✨ O que ele faz?

- Moderação com ban, kick, timeout, tempban, avisos e histórico.
- Atendimento privado com tickets e painel de cargos por botão.
- Sorteios, sugestões, enquetes, lembretes por DM, AFK e boas-vindas.
- Configuração por servidor com `/setup` e diagnóstico pelo `/config ver`.

## 🚀 Bora rodar?

1. Instale o Node.js 26.13.1 e npm 12.2.3. Confira com `node -v` e `npm -v`.
2. Extraia o ZIP desta versão e abra um terminal na pasta. Execute `npm ci --ignore-scripts`.
3. Crie uma aplicação no Discord Developer Portal. Em **Bot**, obtenha o token. Em **OAuth2**, autorize a aplicação no seu servidor com os escopos `bot` e `applications.commands` e as permissões dos módulos escolhidos.
4. Copie `.env.example` para `.env`. Preencha `DISCORD_TOKEN`, `DISCORD_APPLICATION_ID` e `GUILD_ID`. Guarde o token só no arquivo privado.
5. Registre os comandos com `npm run commands:register -- --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO`. Use os mesmos IDs do `.env`.
6. Rode `npm start`. No Discord, abra `/setup` e configure os módulos que seu servidor vai usar.

Para uma instalação contínua, mantenha uma única instância do processo com volume persistente em `data/`. Use `Ctrl+C` ou SIGTERM para desligar antes de atualizar. Consulte as permissões mínimas e a rotina de recuperação nos guias abaixo.

> **Estado da versão:** o `3.0.0` é uma **candidata em desenvolvimento ativo** — ainda não há release publicada dela. A última versão histórica estável é a `2.1.0` (legada; o `LEIA-ME.txt` é o guia histórico daquela versão, com correções pontuais de segurança — para instalar/configurar a 3.0.0, siga este README).

## 🧭 Por onde começar

- **Primeira vez instalando:** siga os passos acima e termine com `/setup` no Discord. Sem pressa: o bot funciona só com o essencial.
- **Administrando uma comunidade:** `/config ver` mostra o estado atual; `/status` mostra a saúde (só para você); guias em [Permissões](./docs/permissoes.md) e [Configuração](./docs/configuracao.md).
- **Desenvolvendo:** [Arquitetura](./docs/arquitetura.md), [Validação local](./docs/validacao.md) e os scripts `npm test`, `npm run benchmark`, `scripts/coverage-report.js`.
- **Contribuindo:** [CONTRIBUTING.md](./CONTRIBUTING.md) — testes sempre com dados fictícios.

- [Permissões e intents](./docs/permissoes.md)
- [Configuração](./docs/configuracao.md)
- [Migração de 2.1.0 e recuperação](./docs/migracao.md)
- [Arquitetura](./docs/arquitetura.md)
- [Validação local](./docs/validacao.md)
- [Discord Developer Portal](https://discord.com/developers/applications)

## 🤝 Quer ajudar?

O SionixBot é open-source, então você também pode fazer parte do projeto!

Encontrou um bug? Tem uma ideia legal? Quer melhorar alguma coisa?

Você pode abrir uma *issue* para relatar um problema ou sugerir uma funcionalidade. Se quiser colocar a mão no código, também pode enviar um Pull Request.

Toda contribuição que ajude o projeto a melhorar é bem-vinda. 💙

## 📜 Licença

O SionixBot é distribuído sob a licença **MIT**.

Consulte o arquivo [`LICENSE`](./LICENSE) para conhecer os termos de uso e distribuição.

---

<div align="center">

Feito com 💙 e muito café por **MrJGodzilla**.

*Um projeto feito para aprender, compartilhar e facilitar a vida de quem quer ter seu próprio bot.*

</div>

## Community Operations Studio V2

Execute `npm ci --ignore-scripts` e `npm run demo` para explorar o Studio com registros fictícios em `http://127.0.0.1:3840`. O bot continua com `npm start`, com o Studio desativado por padrão. Para usar o painel com o bot, consulte a [dashboard](docs/dashboard.md) e o [OAuth](docs/autenticacao.md).

A V2 local inclui revisão manual de tempbans e exige recriar painéis de cargos legados para aprovar seus acessos. Confira [migração](docs/migracao.md), [matriz de módulos](docs/dashboard.md) e [estado da entrega](docs/IMPLEMENTATION-STATUS.md).
