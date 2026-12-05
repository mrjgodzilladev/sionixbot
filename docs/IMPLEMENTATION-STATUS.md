# Status da modernização

## Onda 1 — Fundação validada

- Checkout `feature/sionixbot-modern-v1`, baseline `19f21c3632e8c6418ae4b1c70b06d5839c8437a5`, Node 26.13.1 e npm 12.2.3.
- `.gitignore` protege configurações privadas, bancos, arquivos auxiliares SQLite, logs, backups, transcrições e artefatos. Os dois exemplos continuam rastreados e o exemplo JSON perdeu o canal específico da instalação legada.
- `package.json`, `package-lock.json`, `tsconfig.json`, `src/core/config.js`, `src/core/config-contract.ts` e `test/config.test.js` introduzem build incremental e testes com o runner nativo do Node, sem Vite. A checagem estrita cobre TS próprio. Declarações de dependências e JS legado ficam fora da checagem.
- A inspeção histórica por nomes identificou WAL e SHM removidos em revisão anterior. A busca por padrões comuns de segredos nos arquivos de texto rastreados retornou zero correspondências. Não foram lidos arquivos privados de configuração ou bancos históricos.
- `npm ci --ignore-scripts` da baseline e a checagem de sintaxe do JS legado passaram. O único script de instalação identificado na baseline era o do better-sqlite3. O carregamento do driver nativo ainda precisa de validação.
- O aviso alto GHSA-37g9-w4hg-h9qr em `ws` foi mitigado atualizando o lockfile para 8.23.1, dentro do intervalo suportado pela dependência pai. O npm reportou zero avisos após a atualização.
- `npm test`, `npm run typecheck`, `git diff --check` e a verificação dos padrões de ignore passaram. Nenhuma conexão com o Discord foi aberta.

## Onda 2 — Autorização

### Alterações e validação

- `src/core/authorization.ts`, `src/core/role-panel.js`, `src/core/database.js`, `src/commands/config/rolebutton.js` e `src/events/interactionCreate.js` vinculam botões a registros de servidor, canal, mensagem e cargo e consultam permissões de cargo e hierarquia a cada ação.
- `src/modules/tickets/index.js` exige proprietário ou membro do cargo de suporte com Gerenciar Canais. A transcrição automática foi desabilitada enquanto a política de retenção e acesso está pendente.
- `src/core/{confirm,permissions}.js` e `src/commands/mod/{ban,kick,clear,softban,tempban,nuke}.js` vinculam confirmações à sessão e revalidam ações administrativas confirmadas. A recriação de canal ficou desabilitada.
- `test/authorization.test.js` e `test/config.test.js` passaram com seis testes. Build, typecheck e diff check passaram. A centralização de outros comandos e componentes permanece em andamento.

## Onda 3 — Banco e isolamento

O rebuild da dependência legada foi bloqueado pela política de scripts do npm 12. O teste local com `better-sqlite3` confirmou que o binding não estava disponível. Uma consulta em memória confirmou que o SQLite integrado ao Node 26.13.1 executa no ambiente.


### Alterações e validação

- `src/core/{database,store,sqlite-backup}.js` e `src/data-cli.js` abrem SQLite nativa, aplicam migrações por versão e permitem backup consistente e restauração validada para arquivo novo.
- `src/core/config.js`, `src/core/config-contract.ts`, `src/commands/config/config.js` e os consumidores carregam configurações pelo servidor. A importação legada exige confirmação explícita via ambiente e não sobrescreve configuração já salva.
- `test/store.test.js` verifica a migração com SQLite temporário, a leitura de registros isolados por guild e a restauração de backup com mudanças em WAL. O teste de banco ilegível passou.

## Onda 4 — Agendador persistente

- `src/core/{job-runner,scheduler,store}.js`, `src/commands/social/{lembrete,cancelarlembrete}.js`, `src/commands/mod/tempban.js` e `src/modules/giveaway/index.js` receberam fila persistente, limites, recuperação, classificação de resultados e espera progressiva.
- Testes cobrem reinício com claim vencido, rate limit, cancelamento com identificação de comunidade e usuário, limite por guild e falha permanente.
- Tempbans legados ficaram fora da fila automática. A verificação de marca e sua limitação de concorrência na API estão em `docs/arquitetura.md`.

## Onda 5 — Recursos e runtime

- `src/index.js`, `src/core/lifecycle.js` e `src/core/loader.js` usam intents explícitos e encerramento por sinal. Um teste confirma que o banco fecha após drenar o agendador, inclusive quando o teardown do cliente falha.
- `src/register.js`, `src/events/ready.js` e `reset.js` isolam o registro de comandos em uma ação administrativa explícita.
- `src/commands/config/setup.js`, `src/commands/social/historico.js` e os módulos sociais e de moderação preservam o fluxo sem painel web. A duplicação legada de enquetes no arquivo de histórico foi corrigida. `test/modules.test.js` carrega os comandos e simula aberturas e fechamentos concorrentes.
- Snipe, recuperação indiscriminada, nuke, transcrição automática e sanções automáticas por contagem de avisos foram desativados. A evolução de política de transcrição e automoderação fica no backlog.

## Onda 6 — Validação e entrega local

- `.github/workflows/ci.yml`, `scripts/benchmark.js`, `README.md`, `LEIA-ME.txt`, `SECURITY.md`, `LICENSE`, `CHANGELOG.md`, `CONTRIBUTING.md` e os guias em `docs/` cobrem CI, medição, instalação, migração, segurança e manutenção.
- Build, typecheck, 14 testes, instalação pelo lockfile e auditoria npm passaram. A CI remota e a integração real com Discord ficam pendentes de execução autorizada.
- Versão proposta e aplicada ao manifesto e lockfile: 3.0.0, devido à quebra de configuração, armazenamento e registro de comandos. Commit sugerido: `feat: moderniza o núcleo de comunidades do SionixBot para v3`.
- ZIP, SHA-256 e benchmarks estão em `artifacts/`. O ZIP inclui código-fonte e build. O HEAD permanece na baseline.

Próxima operação quando houver autorização de validação externa — em uma comunidade exclusiva de teste, registrar os comandos na aplicação de teste e exercitar a matriz de permissões de `docs/permissoes.md`.

## V2 — Onda 1, núcleo e segurança

- Workspace e remoto conferidos. Branch `feature/sionixbot-v2`, HEAD `69295ea0ff8b5973d257a7fd36a57894d0ce279d`, Node 26.13.1 e npm 12.2.3. Antes das alterações passaram build, typecheck e 14 testes com 39 comandos carregados.
- Benchmark V1 reproduzido com o script existente em uma execução local. Inicialização 2,492 ms, leitura p95 0,023234 ms, escrita p95 0,017313 ms, núcleo com 500 tarefas 56,912 ms, RSS final 71.774.208 bytes e heap final 4.290.064 bytes. CPU ociosa de 2,453 ms em 2.512,606 ms de relógio (~0,098%).
- SB-14: o commit `88abb61` adicionou blobs `data/sionix.db-shm` (32.768 bytes) e `data/sionix.db-wal` (333.752 bytes), removidos em `43e06ea`. Os commits estão alcançáveis a partir de referências remotas locais. A possibilidade de dados privados no WAL segue inconclusiva. A distribuição pública definitiva fica pendente de análise autorizada pelo mantenedor.
- SB-04: expirações compatíveis ficam registradas para revisão manual, sem chamada automática de desbanimento. SB-10: transcrições continuam desabilitadas. SB-13: loop com lotes seriais de até 20, pausa após rate limit e espera adaptativa ociosa. SB-18: criação vincula a aprovação do administrador às permissões atuais do cargo. Painéis legados ficam suspensos e alterações relevantes suspendem o painel ao tentar usá-lo. Sobrescritas que alteram a visibilidade são proibidas.
- Build, typecheck e 14 testes passaram após as alterações, incluindo casos de expiração manual e canais privados. Integração real segue pendente.

Próxima operação: medir o loop com o adaptador sintético e introduzir revisões de configuração antes da API web.

## V2 — Ondas 2 e 3, Studio local

- API opcional com HTTP nativo, OAuth2 Discord com state e PKCE S256, rotação de sessão em memória, CSRF, restrições de origem, rate limit, CSP e autorização por comunidade revalidada no servidor.
- Demo separada e descartável. Command Center com contadores de SQLite e Setup Studio com prévia, referências Discord aprovadas e controle de revisão compartilhado com os comandos.
- A suíte local passou com 17 testes. Playwright em Chromium passou em desktop e mobile para configuração, navegação, tema, reset e estado vazio. Capturas em `artifacts/capturas/`.

## V2 — Ondas 4 e 5, módulos disponíveis

- Consultas paginadas de moderação, revisão de tempbans, tickets, cargos, fila, sorteios, enquetes e sugestões. Cancelamento confirmado de lembretes pendentes. Segurança mostra referências inválidas. Observabilidade de processo exige operador explicitamente configurado ou a demo.
- Tickets e cargos preservam ações do bot. O Studio usa a mesma política do botão para encerrar tickets, com confirmação e exigência adicional de Gerenciar Servidor e Canais. Mutação web de painéis, notas administrativas e automações declarativas ficam fora do primeiro corte. Data Center continua na CLI offline.

Próxima operação: executar novamente testes HTTP e E2E após os incrementos de módulos e validar um ZIP extraído.

## V2 — Onda 6, entrega local

- Node 26.13.1 e npm 12.2.3. Build e typecheck passaram, 17 testes de núcleo/API passaram e 2 testes E2E passaram no Chromium em desktop e mobile. Auditoria do lockfile sem vulnerabilidades reportadas.
- Relatórios em `docs/AUDIT-V2.md`, `docs/COMPARATIVO-V1-V2.md` e `docs/dashboard.md`. Dados de benchmark e capturas em `artifacts/`.
- Nome: SionixBot — Community Operations Studio. Descrição: plataforma open-source de operação de comunidades Discord com bot autônomo e dashboard opcional. O manifesto conserva `3.0.0` neste snapshot, pois a expiração manual e a nova aprovação de painéis mudam o comportamento. Commit sugerido: `feat: adiciona Community Operations Studio V2 ao SionixBot`.
- CI remota, integração Discord real e distribuição pública definitiva permanecem pendentes. Veja a matriz de módulos e o backlog V3.

Próxima operação após a validação local do ZIP: com autorização específica, avaliar se o WAL histórico contém dados privados. A integração Discord exige uma aplicação e comunidade de teste autorizadas.

Validação concluída no ZIP extraído: instalação offline pelo lockfile, typecheck, build, 17 testes e 2 E2E aprovados. Hash verificado. Evidências em `artifacts/validacao-studio-v2.txt`; o ZIP preserva o checkpoint imediatamente anterior à validação.
