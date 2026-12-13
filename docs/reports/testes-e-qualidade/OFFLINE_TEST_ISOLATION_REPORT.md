# OFFLINE_TEST_ISOLATION_REPORT — GOV-016 Onda 1 (V4-016-02)

## Procedimento oficial

`node scripts/run-offline.js [--timeout-ms N] -- <comando...>` é o entrypoint central de ensaios. Antes de executar qualquer coisa ele:

1. **Classifica** o comando pelo `argv[1]` normalizado: `boot` (`dist/index.js`), `register` (`dist/register.js`), allowlist `offline-safe` (doctor/support/privacy-plan/data-cli/demo loopback/scripts de teste/benchmarks nomeados) ou `unknown`.
2. **Sonda o isolamento** (rota default presente? DNS bloqueado?) — em Linux lê `/proc/net/route` **e** `ipv6_route`; fora de netns real, `boot`/`register`/`unknown` são **recusados** com `SB-ISO-001`, sem fallback para o host.
3. **Sanitiza o ambiente**: remove token/IDs/secrets de Studio, proxies (`HTTP(S)_PROXY`, `npm_config_proxy`, `FTP_PROXY`) e tokens de registry/CI do filho; registra só os **nomes** removidos.
4. **Supervisiona**: processo em grupo próprio; `--timeout-ms` aplica SIGTERM ao grupo e SIGKILL após 5s; SIGINT/SIGTERM do operador são repassados ao grupo (sem órfãos cooperativos).

Preparação (download de dependências/imagens) é fase separada com rede; execução de produto/testes roda sob o runner — em container, com `--network none` (nem DNS nem IP alcançam fora; loopback do namespace continua para contratos/sentinelas locais).

## Evidências executadas

- **Suíte completa em netns** (Node 22.18.0, `--network none`): **193 pass + 1 skip justificado, 0 fail** — loopback dos contratos/servidores locais funciona; nada externo é necessário.
- **Boot via runner em netns:** `isolado=true` (sem rota default + DNS bloqueado); com token removido pelo saneamento, recusa pré-rede (`DISCORD_TOKEN deve ser configurado`); com token em arquivo, tentativas ficam **locais** (sem egress possível por construção do namespace).
- **Sentinela externa ao domínio:** servidor HTTP do host em `127.0.0.1:8899` recebeu **0 requisições** do container (loopback do netns é outro loopback; `ECONNREFUSED` local); `fetch` a `discord.com` → `EAI_AGAIN`.
- **Host sem isolamento:** boot/register/unknown recusados **antes** de executar (teste de integração prova que nenhum banco foi criado); comandos allowlisted rodam com env saneado (filho observador não vê token/proxy — provado em teste).
- **Classificador ancorado** (corrida pós-V4): nomes artesanais (`/tmp/demo.js`, `benchmark-evil.js`) não são `offline-safe`; caminhos absolutos/`./dist/…` ainda classificam boot/register.

## Limites honestos

- O runner não impede um operador determinado de ignorá-lo e rodar `node dist/index.js` direto no host — o isolamento é propriedade do **procedimento oficial e da CI** (esteira), não uma fronteira de segurança do produto. Por isso boot sempre deve ser tratado como capaz de alcançar a rede quando executado fora de netns.
- CI preparada localmente: matriz existente + runner/testes de isolamento; **nenhuma alegação de netns no GitHub Actions** (não implementada ali nesta etapa — fica como encaminhamento).
- Um token sintético **não** é isolamento; `.env` em arquivo continua sendo lido pelo bot — a garantia é o namespace, não o saneamento.
