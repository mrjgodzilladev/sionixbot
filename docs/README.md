# Knowledge Center

Documentação do SionixBot organizada por nível de experiência. Comece pelo seu perfil — cada página diz o que você precisa saber antes, o que fazer e o que pode dar errado.

## Comece aqui (nunca programou?)

1. [O que é o SionixBot e o que ele não é](./inicio/01-comecar-do-zero.md) — conceitos em linguagem simples.
2. [Instale seu primeiro bot](./instalacao/pacote-de-producao.md) ou [pelo código-fonte](./instalacao/codigo-fonte.md).
3. [Crie sua aplicação no Discord](./inicio/02-guia-discord.md) — passo a passo textual do Portal (token, convite ao servidor, IDs).
4. [Primeira configuração na comunidade](./configuracao/primeiros-passos.md).
5. [Perguntas frequentes](./suporte/faq.md) e [glossário](./inicio/glossario.md) quando um termo travar.

Ordem canônica: instalar → criar a aplicação → preencher o `.env` → Doctor → registrar → iniciar.

## Guias de entrada (por assunto, GOV-018)

- [QUICKSTART](./QUICKSTART.md) · [INSTALL](./INSTALL.md) · [HOSTING](./HOSTING.md) · [CONFIGURATION](./CONFIGURATION.md) · [COMMANDS](./COMMANDS.md)
- [DEVELOPMENT](./DEVELOPMENT.md) · [ARCHITECTURE](./ARCHITECTURE.md) · [TROUBLESHOOTING](./TROUBLESHOOTING.md) · [UPDATING](./UPDATING.md) · [BACKUP-RESTORE](./BACKUP-RESTORE.md)
- Tutorial completo em texto puro (do zero absoluto): [../LEIA-ME.txt](../LEIA-ME.txt)

## Operação (quem administra a comunidade ou a hospedagem)

- [Instalação por ambiente](./instalacao/) · [Hospedagem](./hospedagem.md) · [Docker](./instalacao/docker.md)
- [Referência de configuração (`.env` completa)](./configuracao/referencia-env.md)
- [Comandos por objetivo (tutoriais)](./comandos/tutoriais.md) · [Referência completa](./comandos/referencia.md)
- [Manual do Studio (opcional)](./studio/manual.md)
- [Atualizar sem perder dados](../MIGRATION_GUIDE.md) · [Backup e recuperação](./manutencao/backup-e-recuperacao.md)
- [Exclusividade (uma instância por dados)](./manutencao/exclusividade-lock.md)
- [Doctor e diagnóstico](./manutencao/doctor.md) · [Support Report](./manutencao/support-report.md)
- [Erros operacionais (catálogo)](./erros-operacionais.md) · [Incidentes](./incidentes.md)
- [Privacidade: o que fica, onde fica, como pedir exclusão](./privacidade/dados-pessoais.md)
- [Exclusão individual assistida (operador)](./privacidade/exclusao-administrativa.md) · [Retenção: planejamento somente leitura](./privacidade/retencao-planejamento.md) · [Backup criptografado](./privacidade/backup-criptografado.md) · [Modelo de política de privacidade](./privacidade/modelo-politica-privacidade.md)
- [Criptografia de infraestrutura](./seguranca/criptografia-infraestrutura.md)
- [Desinstalar e transferir a administração](./manutencao/desinstalacao-e-transferencia.md)
- [Avaliação para empresas](./empresas/avaliacao.md)

## Desenvolvimento e auditoria

- [Arquitetura e estrutura do projeto](./arquitetura.md)
- [Contribuindo](../CONTRIBUTING.md) · [Testes e QA Engine](./desenvolvimento/testes-qa.md)
- Relatórios técnicos de prontidão ficam na raiz do repositório (ex.: `NODE_COMPATIBILITY_REPORT.md`, `SINGLE_INSTANCE_REPORT.md`) — são evidências de engenharia, não guias de uso.
