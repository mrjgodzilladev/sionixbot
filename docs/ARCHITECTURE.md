# Arquitetura (ARCHITECTURE)

Mapa rápido do código. O documento completo (decisões, diagramas e histórico) está em [./arquitetura.md](./arquitetura.md) — este arquivo é a porta de entrada.

## Estrutura

```
src/
  index.js            subida do bot: intents mínimas, wiring, shutdown
  register.js         registro/reconciliação dos comandos de barra no Discord
  commands/           um arquivo por comando (config, mod, social, fun, util)
  core/               núcleo: config, banco, locks, agendamento, logs, saúde do gateway
  modules/            funcionalidades ligáveis por servidor (tickets, sorteios)
  events/             eventos do Discord (ready, interações, mensagens)
  web/                Studio: servidor web local, OAuth, demo
scripts/              Doctor, pacote de produção, runner offline, QA
test/                 suíte offline (node:test) + ensaios focados
examples/             exemplos públicos mantidos por teste
```

## Ideias centrais

- **Uma instância por pasta de dados.** A exclusividade é adquirida (lock em SQLite) *antes* de abrir/migrar o banco principal; segunda instância é recusada, nunca "tenta dividir".
- **SQLite nativo, sem serviço externo.** Adaptador único sobre `node:sqlite` (Node 22.18+/24.x/26.13.1+), migrações 1–7 transacionais, WAL com tetos e verificação de integridade na abertura.
- **Auditoria durável.** Ações de moderação gravam primeiro num outbox local (append + fsync) e são aplicadas de forma idempotente — quedas no meio não perdem nem duplicam o registro.
- **Trabalho agendado sobrevive a reinício.** Lembretes, sorteios e revisões de ban temporário são `jobs` com lease e limite de tentativas na fila do banco, não timers em memória.
- **Saúde honesta do gateway.** `/status`, `/ping` e `/botinfo` leem um helper por shard (`src/core/gateway-health.js`): conectado-mostrando-conectado, indisponível-mostando-indisponível.
- **Shutdown com orçamento único.** Ctrl+C/SIGTERM encerram por fases com teto global (20 s), cancelamento forçado verificado do gateway e liberação do lock em `finally`.
- **Ferramentas administrativas fora do runtime.** O executor de privacidade e o planejador de retenção são CLIs do operador, isolados do bot/Studio/comandos; a retenção é somente leitura por construção.
- **Studio em loopback.** O painel web escuta só em `127.0.0.1`, exige OAuth2+PKCE e CSRF para escrever, e fica desligado por padrão.

## Onde começar a mexer

- Novo comando → [DEVELOPMENT](./DEVELOPMENT.md) (exemplo testado em `examples/comando-abracar.js`).
- Ligar/desligar comportamento por servidor → módulos em `src/modules` + `/setup`.
- Dúvida sobre compatibilidade (Node, discord.js) → [./arquitetura.md](./arquitetura.md) e os relatórios de prontidão na raiz do repositório.
