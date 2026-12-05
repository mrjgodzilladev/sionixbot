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
