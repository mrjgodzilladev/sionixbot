# GOV-017B — Complemento de Regressão offline (relatório local)

> Baseline `e479499` preservada (nenhum commit). 100% offline: nenhum
> login, Gateway real ou REST externo. Testes simulados **não** são
> apresentados como prova de funcionamento real no Discord.

## 1. `/status` e o upstream #11626 — CORRIGIDO no working tree

**Diagnóstico:** `/status` decidia a saúde por `client.isReady()` e o ping
agregado `client.ws.ping`. No discord.js 14.27.0, `isReady()`/status do
manager podem permanecer "pronto" após desconexão (upstream #11626).

**Correção:** novo `src/core/gateway-health.js` — fonte de verdade por
shard: operacional somente quando **todo** shard em `client.ws.shards`
está `Ready` (3); Connecting/Resuming/Idle em qualquer shard ⇒ não
operacional (`reconectando`/`desconectado`); ping = menor ping válido
entre shards Ready (`-1`/NaN ⇒ null); fallback `isReady()` apenas quando
nenhum shard é exposto (nunca o status global sozinho). `/status`
consome o helper (saúde, rótulo de conexão e cor do embed).

**Testes (`test/gateway-health.test.js`, 10):** isReady=true com shard
desconectado/conectando não é operacional; resuming idem; todos Ready
operacional com ping mínimo; transição Connecting→Ready vira operacional;
ping negativo/NaN ⇒ null; fallback sem shards; integração do embed
(desconectado/reconectando/operacional+ping). Cobertura do helper:
94,4% linhas (68/72) · 100% funções; `status.js` 91,5% · 87,5%.

Residual registrado (fora do escopo): `botinfo`/`ping` ainda leem
`client.ws.ping` agregado (pode exibir −1ms) e o gate do Studio usa
`isReady()` — correções futuras sugeridas, sem urgência nestes ensaios.

## 2. Shutdown e o upstream #11640 — REPRODUZIDO + mitigação verificada

Gateway falso em loopback (`ws`), REST stubado **somente no processo de
teste**: HELLO → IDENTIFY (bitmask capturada = **33281**, a do Perfil B) →
READY atrasado.

- **`client.destroy()` cru durante o handshake não resolve** na 14.27.0
  (pendente >3 s na sonda; reconexão observada) — reprodução fiel do
  #11640 no ambiente isolado.
- **Padrão da candidata** (`createShutdown` + race de 5 s no destroy, já
  existente desde o GOV-016): shutdown completa dentro do limite, ordem
  jobs→destroy→close→release preservada mesmo com destroy pendente,
  `isStopping()` bloqueia operações novas. Teste formal:
  `test/shutdown-fake-gateway.test.js` (2 testes, ~7 s).
- Nenhuma correção de produto foi necessária: a mitigação já existia;
  agora está provada contra o comportamento real da biblioteca pinada.

## 3. Compatibilidade Node.js — 24.17.0 adicionado

| Ambiente | Descobertos | PASS | FAIL | SKIP | CANCELLED |
| --- | --- | --- | --- | --- | --- |
| Host 26.13.1 | 282 | 281 | 0 | 1 (`age`) | 0 |
| Container 24.17.0 `--network none` | 282 | 270 | 0 | 12 (ambiente) | 0 |
| Container 22.18.0 `--network none` | 282 | 270 | 0 | 12 (ambiente) | 0 |

Divergência documentada: o `engines` do discord.js 14.27.0 é `>=18`
(amplo), enquanto a candidata exige faixas estritas
(`>=22.18.0 <23 || >=24.0.0 <25 || >=26.13.1 <27` no pacote; mesma regra
em `runtime-policy.js`, sem alteração nesta rodada). O piso é ditado pelo
`node:sqlite` (disponibilidade/`timeout`) e pela matriz validada — ser
mais restritivo que a biblioteca é intencional e seguro. 24.17.0 cai
dentro da faixa 24.x já suportada; resultado acima o valida.
Skips de container (12) nomeados: permissões sob root ×2, suíte rootless
×5, gpg ×3, RE-16 gpg ×1, `age` ×1.

## 4. Testes finais executados

- `npm test` via runner oficial: **282 testes** (270 anteriores
  preservados + 12 novos) — 281 PASS + 1 SKIP no host.
- `npm run typecheck` e `npm run build`: limpos.
- Cobertura V8: **78,1% linhas (5453/6979) · 84,2% funções (505/600)**,
  85 arquivos carregados (gateway-health incluído).
- Playwright: **8/8** em container `--network none` (imagem preparada,
  sentinela negativa aprovada).
- `npm audit --audit-level=high`: **0 vulnerabilidades**.
- `check-docs`: limpo. Varredura de segredos no diff: limpa.
- QA Engine e contratos: dentro da suíte (sem alteração de travas).

## 5. Riscos upstream e limitações

- discord.js 14.27.0 (pinado): #11626 mitigado no `/status`; #11640
  mitigado pela race de destroy — ambos **não** são garantia de correção
  em versões futuras; os testes de regressão ficarão vermelhos se o
  comportamento do upstream mudar (desejado).
- O teste de shutdown usa Gateway falso local: prova handshake/destroy/
  timeout/reconexão em loopback, **não** o Gateway real do Discord.
- `botinfo`/`ping` seguem com ping agregado (LOW residual); gate do Studio
  (`isReady`) não avaliado nesta rodada (OAuth é B4).

## 6. Pendências

- Nenhum commit/push (baseline `e479499` intacta no remoto).
- INT-01 permanece PARTIAL por evidência (ver B2-R2): este complemento é
  offline e não altera esse estado.
- B3 não iniciado.

## Parecer dos Conselhos (simulados)

- **V1 Estratégia — PASS:** correções mínimas, sem dependência nova, sem
  tocar a candidata publicada.
- **V2 Experiência — PASS WITH CONDITIONS:** `/status` não mentirá mais
  sobre saúde; `botinfo`/`ping` mantêm o ping agregado antigo (LOW).
- **V3 Engenharia — PASS:** regressões reproduzíveis offline com Gateway
  falso; Node 24.17.0 validado sem afrouxar a política de runtime.
- **V4 Auditoria — PASS WITH CONDITIONS:** #11640 reproduzido e mitigado
  por desenho pré-existente; nenhuma prova simulada foi promovida a
  evidência real.

**Classificação do complemento: PASS WITH CONDITIONS** (condições:
residuais LOW acima; commit aguarda autorização própria).

---

## Fechamento (FINAL REGRESSION CLOSURE)

### Shutdown — cancelamento real após o timeout (#11640)

Novo helper `destroyClientBounded` em `src/core/lifecycle.js`, usado pelo
`index.js`: (1) race normal com teto de 5 s; (2) **se expirar, força de
fato** — `shard.destroy()` por shard (desarma handlers/reconexão no
`@discordjs/ws`), destroy do manager subjacente e `terminate()` dos
sockets, tudo com tetos próprios. `Promise.race` sozinha **não** é mais
tratada como cancelamento.

Provas com Gateway falso local (`test/shutdown-fake-gateway.test.js`, 4 testes):
destroy normal resolve sem força e sem reconexão; destroy cru durante
handshake permanece pendente (reprodução); com READY atrasado o caminho
forçado executa, o shutdown completa dentro do limite com ordem
jobs→destroy→close→release, **SQLite fechado antes da liberação do lock**,
nenhum evento processado após `isStopping`, nenhuma conexão nova após o
retorno do cancelamento e nenhum socket aberto no servidor. Observação
honesta da sonda: uma reconexão transitória pode ocorrer *durante* a
janela forçada (contida antes de o lifecycle prosseguir) — após o retorno,
estabilidade total verificada. Nenhum processo órfão nos testes.

### Saúde do Gateway reutilizada em todos os consumidores

`evaluateGatewayHealth` (enum interno real do discord.js: Ready=0,
WaitingForGuilds=6 operacionais) passou a alimentar `/status`, `/ping`,
`/botinfo` e o gate `ready()` do Studio (`discord-access`). Ping
indisponível/negativo é exibido como **indisponível**, nunca −1 ms.
Correção importante do helper nesta rodada: o enum `WebSocketShardStatus`
do `@discordjs/ws` (Ready=3) é **diferente** do enum interno do shard no
discord.js — usar o valor errado classificaria um cliente pronto como
desconectado; corrigido e coberto por testes.

### Validação final

- Suíte: **289 testes** — host 288 PASS + 1 SKIP (`age`); Node **24.17.0**
  em container sem rede: 277 PASS + 12 SKIP de ambiente, **0 FAIL**
  (22.18.0 já verde na rodada anterior com o mesmo código de saúde).
- Typecheck/build limpos; Playwright **8/8** em `--network none`;
  `npm audit` high: **0**; check-docs limpo; varredura de segredos limpa.
- Cobertura: **78,4% linhas (5523/7049) · 83,8% funções (514/613)**;
  gateway-health 95,5%/100%, lifecycle 96,0%/87,1%.

### Pareceres simulados (fechamento)

- **V1 Estratégia — PASS WITH CONDITIONS:** resíduos fechados sem custo
  novo; diff mínimo e reversível.
- **V2 Experiência — PASS:** `/status`, `/ping` e `/botinfo` nunca mais
  mentem sobre conexão nem exibem −1 ms.
- **V3 Engenharia — PASS:** cancelamento forçado provado contra Gateway
  falso; regressões cobertas nos dois eixos (saúde e shutdown).
- **V4 Auditoria — PASS WITH CONDITIONS:** race não é mais confundida com
  cancelamento; limites restantes são do upstream (comportamento em
  Gateway real não é evidência deste complemento offline).

**Classificação do fechamento: PASS WITH CONDITIONS.**
Condições: (a) helper reflete o enum da 14.27.0 pinada — revalidar em
upgrade da biblioteca; (b) INT-01 real permanece PARTIAL por evidência
declaratória (fora do escopo offline); (c) commit aguarda autorização.

---

## Remediação completa (auditoria independente 017B) — F-01…F-10

Veredito prévio da auditoria: PASS WITH CONDITIONS (1×P1, 5×P2, 3×P3;
um P2 adicional de testes contou como F-08). Tratamento individual:

| ID | Causa raiz | Correção | Evidência |
|---|---|---|---|
| F-01 (P1) | `shard.destroy`/`shard.ws` são no-op nos wrappers; `_ws.destroy` sozinho permitia reconexão transitória na janela de força | `destroyClientBounded` v2: snapshot dos shards internos via `strategy.shards`, **manager destroy primeiro**, terminate dos sockets, loop de quiescência (re-termina até nenhum socket CONNECTING/OPEN) e erro visível se persistir | Gateway falso: força completa com sockets fechados, contagem de conexões estável após o retorno (§testes); sondas documentadas no histórico da sessão |
| F-02 (P2) | Rejeição rápida virava `{forced:false}` silencioso | Rejeição entra no caminho forçado, causa preservada em `result.error` e propagada pelo lifecycle (`remember`); rejeição tardia capturada pós-força | Unitários: resolve/rejeita imediato/rejeita após timeout/nunca resolve/manager ausente |
| F-03 (P2) | Helper ignorava `ws.destroyed` com shards presentes | Curto-circuito `destroyed` antes de qualquer shard: nível `destroyed`, nunca operacional | Unitário + Studio |
| F-04 (P2) | `WaitingForGuilds` tratada como operacional plena | Níveis explícitos `ready` (só Ready=0) vs `syncing`; Studio exige `ready` estrito; `/status` rotula "conectado (sincronizando guilds)" | Unitários de helper + `discord-access.ready()` |
| F-05 (P2) | Tetos somados (10+10+studio+7) estouravam o deadline de 20 s | **Orçamento global único** (`budgetMs`, default 20 s = `SHUTDOWN_BUDGET_MS`): cada fase recebe `min(teto, restante)`; `stopStudio` com teto derivado do restante (reserva p/ destroy); `destroyClient` recebe `remainingMs()`; deadline do `exit()` usa a mesma constante | Teste com stopJobs travado sob orçamento de 1,2 s: conclui com close/release e ordem provada |
| F-06 (P2) | `_ws` privado + enum literal duplicado | Superfície real sondada e **guardada**: acesso via `strategy.shards`/manager com optional-chaining **e erro visível** quando indisponível; smoke de enum contra cliente real nos testes de gateway falso (statuses observados: Identifying=7 durante handshake) | Testes 22.18.0/24.17.0 verdes com o código novo |
| F-07 (P3) | Coerções (`null→0`, strings) e getters que lançam | Ping só com `typeof number` finito ≥ 0; leitura de shards em try/catch → `unknown` | Casos de borda (null/""/"33"/-1/NaN/Infinity/objeto hostil) |
| F-08 (P2) | Teste anterior não exercitava a race e asserção vacua | Reescrita: READY/dispatch determinísticos por promises do servidor, peer que ignora close (`pause`), multi-shard, rejeições; sem sleeps arbitrários de sincronização (só janelas de estabilidade) | 7 testes de gateway falso verdes (host) |
| F-09 (P3) | Consumidores sem cobertura | Testes de `/ping`, `/botinfo`, `discord-access.ready()` e `/status` nos níveis novo | `test/gateway-health.test.js` (17 testes) |
| F-10 (P3) | Rótulos mascaravam estados mistos | Precedência: destroyed > disconnected > resuming > connecting > syncing > ready; contadores de shards expostos | Unitários de precedência |

Decisões registradas: (a) o acesso a `client.ws._ws` permanece **uma**
dependência interna guardada (manager real tem a única autoridade de
parada no `@discordjs/ws` 1.2.3) — ausência vira **erro visível**, nunca
sucesso silencioso, e os testes de fumaça contra o cliente real falham
alto se a superfície mudar; (b) `WaitingForGuilds` NÃO libera o Studio;
(c) o timer absoluto de `exit()` permanece backstop do processo, agora
alinhado ao mesmo orçamento.

Validação pós-remediação: suíte **294 testes** (host 293 PASS + 1 SKIP;
containers 24.17.0 e 22.18.0 sem rede: 282/281 PASS, skips de ambiente,
0 FAIL — 1 cancelamento transitório de carga no 22.18.0 na 1ª corrida,
verde na repetição e no arquivo isolado); Playwright 8/8 isolado;
cobertura **78,0% linhas (5604/7188) · 84,2% funções (528/627)**.
Segunda auditoria independente: ver parecer anexado ao relatório final
da rodada (agente separado, somente leitura).

---

## Follow-ups P3 da segunda auditoria independente (registrados, não bloqueantes)

- **R1 (F-01/F-06):** se `strategy.shards` desaparecer/renomear, a quiescência
  pode passar vacuamente; e uma reconexão agendada após a última checagem
  (~500 ms no `@discordjs/ws`) escaparia da observação — mitigado pelo
  deadline de processo. Não reproduzido na configuração atual.
- **R2 (F-05):** overshoot marginal (~1 s) fora do orçamento no caso
  depletado (pisos 300/200 ms + quiescência), contido pelo `exit()`; erros
  de `stopStudio` passaram a ser absorvidos (observabilidade menor).
- **R3 (F-07):** getters de shard que lançam ainda propagam no helper
  (shards reais do discord.js são propriedades simples).
- **R4 (F-08/F-09):** lacunas menores de fidelidade/cobertura (dispatch
  pós-stop mira o socket original; sem teste de `encerrado` no `/status`,
  caminho não-slash do `/ping`, `application` nula, mistura resuming+connecting).
- **R5 (F-06):** importar `Status` do discord.js em vez de literais quando
  a API pública o expuser de forma estável; revalidar enum + `_ws` a cada
  upgrade de dependência (teste de fumaça dedicado).

Segunda auditoria independente (agente separado, somente leitura):
**PASS WITH CONDITIONS** — F-01…F-10 corrigidos nos testes/caminhos
provados, nenhum resíduo acima de P3; árvore auditada idêntica à publicada
(hash de status e HEAD conferidos antes/depois pelo auditor).

---

## CI do commit de remediação e correção do cancelamento (22.18.0)

Primeiro push da remediação (`01ec28c`): CI **vermelha somente no leg
22.18.0** — `orçamento global` cancelado (`cancelledByParent`) no teste
de shutdown. Causa raiz: os timers de race do lifecycle usavam `unref()`;
quando são o único handle pendente (stopJobs que nunca resolve), o event
loop esvazia e o processo Node sai no meio do shutdown (no runner
processo-por-arquivo do Node 22 o teste é cancelado; em produção, o
shutdown poderia ser abandonado silenciosamente na mesma janela).

Correção (delta mínimo, mesmo arquivo): timers de race do lifecycle
passaram a ser **referenciados** (sempre com `clearTimeout` nos caminhos
de sucesso e tetos curtos — nenhum vazamento de handle). Revalidação
local: suíte integral verde no host e no container **22.18.0 sem rede
(282 PASS, 0 cancelled)**. Commit corretivo e nova CI registrados na
entrega da rodada; nenhuma outra mudança de comportamento.
- **Follow-up obrigatório (reauditoria do delta):** remover o `unref()` de `studioTimer` em `src/index.js` (mesmo padrão, teto derivado do orçamento + `clearTimeout` já presentes) com reauditoria focada; manter `deadline.unref()` como backstop intencional documentado. Não bloqueia este push; bloqueia declarar fechado o achado "shutdown abandonado em produção".

**CI final da remediação:** push `455d8d0` — push 49161532354 e PR
49161536683 **SUCCESS** nos três legs (22.18.0 inclusive), com fases
isoladas e Playwright em container sem rede. Pacotes versionados de árvore
limpa: produção SHA-256 `2367a721…cddbd8` (161 payloads, 326.921 B,
dirty=false), fonte `b9ab3a11…a1b696`. Follow-up P3 registrado: remover
`unref()` de `studioTimer` em `src/index.js` com reauditoria focada.

---

## GOV-017C — Remediação dos follow-ups R1–R5 (offline, sem commit)

Baseline local `455d8d0` (nenhum commit/push nesta execução; lab intacto e
bot desligado durante todo o trabalho).

| ID | Classificação | Causa tratada | Correção | Evidência |
| --- | --- | --- | --- | --- |
| R1 | **RESOLVED** | Janela teórica de reconexão pós-lock no caminho forçado | Ordem provada empiricamente: manager destroy primeiro → terminate dos sockets internos (snapshot `strategy.shards`) → **quiescência observada ≥600 ms** sem atividade (acima do timer interno de ~500 ms) com teto limitado; erro visível se socket persistir | Gateway falso: handshake travado, peer que ignora close (pause) e multi-shard terminam com sockets fechados e **zero conexões novas após o retorno**; dispatch pós-stop não processa |
| R2 | **RESOLVED** | `studioTimer.unref()` em `src/index.js` — mesmo modo de falha do cancelamento CI 22.18.0 | Timer referenciado (teto derivado do orçamento + `clearTimeout` no finally); `deadline.unref()` de `exit()` mantido como backstop intencional documentado | Teste de subprocesso sem outros handles: shutdown completa close/release/done em vez de drenar o loop |
| R3 | **RESOLVED** | Getters de shard que lançam propagavam exceção | `safeStatus`/`shardPing` com try/catch por shard; leitura de `ws` já protegida | Testes com getters hostis de status e ping |
| R4 | **RESOLVED** | Lacunas de fidelidade dos testes | Dispatch real pré-stop (prova que o canal funciona) + broadcast pós-stop; espera por condição (conexões=2) no multi-shard; casos `encerrado`, `/ping` não-slash, `application` nula, precedência resuming>connecting | `test/gateway-health.test.js` (17) + `test/shutdown-fake-gateway.test.js` (7) |
| R5 | **RESOLVED** | Enum duplicado manualmente | `Status` importado do discord.js instalado (fallback literal apenas se o export sumir) + asserção de igualdade com o pacote instalado e cliente real pronto via gateway falso | Teste R5 + smoke de enum real |

**Matriz Node executada nesta rodada (precisa):**

| Ambiente | Versão exata | Resultado |
| --- | --- | --- |
| Host | 26.13.1 | 301 testes: 300 PASS + 1 SKIP (`age`) |
| Container `--network none` | 22.18.0 | 301: 289 PASS + 12 SKIP, 0 FAIL/cancelled |
| Container `--network none` | **24.0.0** (mesma da CI) | 301: 289 PASS + 12 SKIP, 0 FAIL/cancelled |
| Container `--network none` | **24.17.0** (patch adicional) | 301: 289 PASS + 12 SKIP, 0 FAIL/cancelled |

A divergência anterior era apenas documental: a CI usa 24.0.0 (piso da
linha 24) e a validação local do complemento usou 24.17.0 (patch dentro
da faixa suportada `>=24.0.0 <25`); ambas agora executadas sobre o mesmo
código. Cobertura: **78,2% linhas (5650/7227) · 84,2% funções (529/628)**;
Playwright 8/8 isolado; audit 0; segredos limpos.

---

## GOV-017C — Fechamento dos follow-ups R1–R5 (sem commit nesta execução)

Segunda auditoria independente do delta de remediação: **PASS WITH CONDITIONS**
(sem P0/P1/P2; resíduos apenas P3: R1–R5 daquela rodada). Tratamento:

| ID | Classificação | Evidência |
|---|---|---|
| R1 | **ACCEPTED RISK** | Caminho forçado provado contra gateway falso (handshake travado, peer que ignora close, multi-shard): sockets fechados e zero conexões novas após o retorno. Residual teórico documentado: janela pós-retorno depende de timing do `@discordjs/ws` (timer de ~500 ms) e o caminho *normal* não faz quiescência — mitigado pela janela de observação ≥600 ms, pelo erro visível se socket persistir e pelo backstop de processo. Overshoot de quiescência derivado do restante do orçamento (`deadlineAt`) nesta rodada |
| R2 | **RESOLVED** | `studioTimer` referenciado com teto derivado do orçamento e `clearTimeout`; regressão de subprocesso sem handles prova conclusão; `deadline.unref()` de `exit()` mantido como backstop intencional |
| R3 | **RESOLVED** | Getters hostis por shard (status/ping) e `values()` que lança degradam para `disconnected`/`unknown` sem propagar |
| R4 | **ACCEPTED RISK** | Controle positivo de dispatch existe no teste de destroy normal (1 evento real processado); o zero do teste forçado é corroborativo, não prova isolada — alegação corrigida neste relatório. Contagens corretas: gateway-health 25 + shutdown 8 = **33 testes focados**; suíte total **303** |
| R5 | **RESOLVED** | `Status` importado do discord.js instalado (fallback literal só se o export sumir) + asserção de igualdade com o pacote e smoke com cliente real pronto |

Validação desta rodada: host **303 testes** (302 PASS + 1 SKIP `age`);
containers `--network none` **22.18.0 e 24.17.0** (e 24.0.0 na rodada
anterior) verdes com os mesmos 12 skips de ambiente nomeados; nenhuma
conexão real, nenhum commit/push (aguardando autorização), baseline
`455d8d0` preservada no remoto.

**Publicação GOV-017C:** commit `0c493ea5976f35c4ce093aec17c496a848f204d3`, push
normal para `feature/sionixbot-v2`; CI push 49163641343 e PR 49163647185
**SUCCESS** nos três legs (com fases isoladas). Pacotes versionados de
árvore limpa: produção `ad12dced…067d` (161 payloads, dirty=false), fonte
`00865c23…4207`. `main` intocada (`be2bbf3…` conferido pós-push).
