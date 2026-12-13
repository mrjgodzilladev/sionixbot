# GOV014C_RESIDUAL_VERIFICATION — HTTP 401 e ressalvas residuais (Etapas B/C)

## Ocorrência HTTP 401 (GOV-014C)

**Classificação: TENTATIVA DE COMUNICAÇÃO EXTERNA CONFIRMADA** (a resposta 401
específica não foi capturada em log — ver limites).

Reconstrução a partir de evidência (comando, ambiente, logs e código — sem
repetir a tentativa):

- **Comando original:** no smoke do pacote extraído (GOV-014C), `.env` da
  fixture continha `DISCORD_TOKEN=Bot CANARYVAL…` (sintético, não-placeholder)
  e executou-se `node dist/index.js`.
- **Caminho no código:** `src/index.js` → `assertSupportedRuntime()` (passa) →
  token presente (passa) → banco abre/loga → `client.login(config.token)`
  (linha 89) pelo discord.js real, **sem mock, shim ou transporte injetado**
  naquele entrypoint. Nenhum servidor loopback participou desse caminho.
- **Rede do ambiente:** o mesmo script havia acabado de concluir
  `npm ci` com sucesso no host — egress existia e foi usado por passos
  anteriores legítimos do ensaio.
- **Evidência arquivada da resposta:** nenhuma linha `401` consta dos logs
  arquivados (o smoke cortava a saída com `head`); a menção a 401 na entrega
  do GOV-014C foi inferência a partir de “token inválido”, não observação
  registrada. Por isso a **origem da resposta específica** é inconclusiva
  documentalmente — mas o **mecanismo** (= login real com token não-placeholder
  em ambiente com egress) só pode produzir saída externa: não existe fonte
  local de 401 naquele caminho.
- **Precisão adicional:** a chegada efetiva da requisição ao serviço externo
  não possui comprovação independente nos arquivos arquivados (não houve
  captura da resposta); o que está provado é o mecanismo (caminho real de
  login + egress disponível + nenhum mock naquele entrypoint).
- **Impacto:** nenhuma credencial real envolvida (token inventado), nenhuma
  autenticação concluída, nenhum registro remoto, nenhum dado pessoal
  trafegou. Classificado como **desvio de procedimento de teste offline**,
  não como vazamento de credenciais.
- **Correção preventiva adotada:** boots de ensaio somente (a) sem token
  (recusa pré-rede) ou (b) em container `--network none`. Ensaio negativo
  executado nesta etapa: namespace sem rede → `fetch` para `discord.com`
  falha com `EAI_AGAIN` (sem egress); boot com token sintético nesse
  namespace girou em retry **local** sem alcançar destino algum; suíte
  completa dentro do container sem rede: **193 pass + 1 skip, 0 fail**
  (loopback dos contratos não é afetado). Limite registrado: a suíte em
  netns foi executada sobre cópia montada; o boot em netns não termina sozinho
  (retry/backoff do gateway) — foi encerrado manualmente; isolamento vale
  pelo namespace, não pela boa vontade do processo.

## RES-014C-01 — Confinamento do motor experimental

Confirmado: nenhum entrypoint de `src/` importa
`scripts/privacy-erasure-apply.js`; nenhum script npm o alcança; o tar de
produção não o contém (conferido por listing). `realpath` dos dois lados +
recusa de arquivo inexistente + recusa de schema pré-v2 + recusa do banco
padrão aplicam-se por **identidade resolvida**, não por nome/`/tmp`/env.
Limite honesto: quem tem o repositório de desenvolvimento pode importar o
módulo e apontá-lo a qualquer arquivo — a separação é estrutural para a
interface distribuída, não uma fronteira de segurança contra o-detentor-do-código (documentado).

## RES-014C-02 — Doctor sem arquivo de lock

Sem `.sionix.lock.db`: o Doctor **inspeciona** com sinais+fingerprint e
declara no detalhe (“sem arquivo de lock operacional…”). Não cria o arquivo
(sonda: fixture sem lock mantém só `sionix.db` antes/depois). Corrida com
runtime iniciando simultaneamente: sinais pré/pós (WAL/SHM/fingerprint)
pegam os estados observáveis; a janela microscópica entre fingerprint final
e stats finais permanece a race residual já declarada — o detalhe de saída
qualifica “no arquivo principal”, sem prometer exclusividade que não houve.

## RES-014C-03 — Outbox compartilhada

Demonstrou-se por leitura de código o risco (linhas de duas instalações no
mesmo arquivo seriam replayadas pela primeira que reivindicar o lock de
replay). Proteção proporcional aplicada: o boot emite aviso explícito quando
`AUDIT_OUTBOX_PATH` resolve para fora do `DATA_DIR` efetivo. Coordenação
distribuída **não** foi implementada; a regra documentada é outbox próprio
por instalação (avisos em `.env` de referência, lock page e relatório de dados).

## RES-014C-04 — Contagens 183 → 185 → 194

- **183** (container GOV-014): suíte ao fim da implementação local.
- **185**: +2 da rodada de correções do V4 no GOV-014 (register sob lock;
  planner legado/malformado).
- **194**: +9 da consolidação 014C (+3 backup-safety, +3 single-instance
  [corrompido/slow-stop/rename], +2 privacidade [lock-held, legado-motor/
  alias], +1 support [package.json malformado]).
Nenhuma atribuição retroativa foi feita: os números de cada época valem
para a árvore da época.

## RES-014C-05 — Criptografia em repouso

Lacuna preservada e declarada: permissões (0600/0700) **não** são
criptografia. Discord Terms §5c exige esforços razoáveis **que incluem**
encryption at rest — o atendimento proporcional hoje é por infraestrutura
do operador (disco/volume criptografado, backup cifrado externo), sem
SQLCipher nem cripto própria. Se o contexto exigir cifra no banco, é projeto
e decisão próprios (não encerrado por documentação).
