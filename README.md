<div align="center">

# 🌀 SionixBot — Community Operations Studio

**Um bot de Discord open-source e auto-hospedado para cuidar da sua comunidade — pensado para quem nunca programou.**

[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT-green.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22.18%2B_%7C_24_%7C_26.13.1%2B-brightgreen.svg)](https://nodejs.org/)

</div>

Todo mundo merece ter um bot próprio no Discord. O SionixBot nasceu dessa ideia: moderação, tickets, sorteios e organização de comunidade num projeto leve, em português brasileiro, que você instala e mantém nos seus próprios servidores — sem depender de serviço pago nem saber programar.

## O que ele faz

- **Atendimento:** tickets privados com painel por botão e política única de fechamento (dono ou equipe de suporte).
- **Moderação:** avisos, ban/softban/tempban com confirmação honesta (inclusive quando a rede falha no meio), histórico e estatísticas.
- **Comunidade:** sorteios, enquetes, sugestões, lembretes por DM, AFK e boas-vindas.
- **Organização:** cargos por botão com aprovação, lock de canal que preserva permissões, modo lento, configuração por servidor com `/setup` e diagnóstico pelo `/status`.
- **Studio (opcional):** painel web em loopback com a mesma autorização do bot — desligado por padrão, nada muda sem ele.

## O que ele não faz

Não é um serviço pronto para usar sem instalar; não coleta o conteúdo das suas mensagens (transcrições e leitura de apagadas ficam desligadas); não promete suporte 24/7, SLA ou certificação empresarial; e não substitui sistemas profissionais de atendimento com equipes grandes e obrigações formais. Os limites estão nos guias — sem letra miúda escondida.

## Comece aqui

**Para quem nunca programou** (30–40 min, com calma):

1. Instale o Node.js (22.18+, 24.x ou 26.13.1+ — recomendado: 26). Confira com `node -v`.
2. Baixe o **pacote de produção** e rode `npm ci --omit=dev --ignore-scripts` (quem clona o código roda `npm ci --ignore-scripts`).
3. Crie a aplicação no [Developer Portal](https://discord.com/developers/applications) (token e IDs — [guia ilustrado em texto](./docs/inicio/02-guia-discord.md)).
4. Copie `.env.example` para `.env` e preencha `DISCORD_TOKEN`, `DISCORD_APPLICATION_ID` e `GUILD_ID`. O token é segredo: não compartilhe.
5. `npm run doctor` — diagnóstico offline que confere tudo sem alterar nada.
6. Registre os comandos: `npm run commands:register -- --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO`.
7. `npm start` → no Discord, `/setup` → teste `/ping` → faça o primeiro backup.

> **Estado da versão:** a `3.0.0` é uma **candidata em desenvolvimento** na branch `feature/sionixbot-v2` — ainda não há release publicada. A última versão histórica é a `2.1.0` (legada; o `LEIA-ME.txt` é o guia dela). Para instalar a candidata, siga este README e o Knowledge Center.

## Knowledge Center

Documentação completa em Markdown, por nível:

- **Comece aqui:** [do zero](./docs/inicio/01-comecar-do-zero.md) · [guia do Discord](./docs/inicio/02-guia-discord.md) · [glossário](./docs/inicio/glossario.md)
- **Instalação:** [pacote de produção](./docs/instalacao/pacote-de-producao.md) · [código-fonte](./docs/instalacao/codigo-fonte.md) · [Docker](./docs/instalacao/docker.md) · [Linux/VPS](./docs/instalacao/linux-vps.md) · [hospedagens](./docs/hospedagem.md)
- **Uso:** [referência de comandos](./docs/comandos/referencia.md) · [tutoriais por objetivo](./docs/comandos/tutoriais.md) · [manual do Studio](./docs/studio/manual.md)
- **Operação:** [atualizar sem perder dados](./MIGRATION_GUIDE.md) · [backup e recuperação](./docs/manutencao/backup-e-recuperacao.md) · [Doctor](./docs/manutencao/doctor.md) · [Support Report](./docs/manutencao/support-report.md) · [exclusividade](./docs/manutencao/exclusividade-lock.md)
- **Segurança e privacidade:** [prevenção](./docs/seguranca/prevencao.md) · [incidentes](./docs/incidentes.md) · [seus dados](./docs/privacidade/dados-pessoais.md) · [catálogo de erros](./docs/erros-operacionais.md)
- **Ajuda:** [FAQ](./docs/suporte/faq.md) · [como pedir ajuda](./docs/suporte/como-pedir-ajuda.md) · [avaliação para empresas](./docs/empresas/avaliacao.md)
- **Índice completo:** [Knowledge Center](./docs/README.md)

## Para quem desenvolvedor

- Arquitetura, testes e QA Engine (offline): [Desenvolvimento](./docs/desenvolvimento/desenvolvimento.md) · [Testes e QA](./docs/desenvolvimento/testes-qa.md)
- Contribuindo: [CONTRIBUTING.md](./CONTRIBUTING.md) — sempre com dados fictícios e sem credenciais reais.
- Mudanças por versão: [CHANGELOG](./CHANGELOG.md). Estado de prontidão e gates: `RELEASE_GATE_MATRIX.md` no repositório.

## Licença

MIT — veja [LICENSE](./LICENSE).

---

<div align="center">

Feito com 💙 e muito café por **MrJGodzilla**.

*Fazer o necessário, fazer bem feito e consumir o mínimo de recursos possível.*

</div>
