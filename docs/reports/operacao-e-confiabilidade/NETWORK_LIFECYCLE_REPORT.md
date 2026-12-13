# NETWORK_LIFECYCLE_REPORT — GOV-016 Onda 2 (V4-016-01)

## Causa raiz do spin observado no GOV-015

Reprodução instrumentada em namespace sem rede (CPU-profiler + contagem de
ticks de CPU), com e sem pipe truncado:

- **Boot saudável sem rede:** falha de login encerra em **~0,4 s** (DNS falha
  imediato → catch → exit 1). Nada de retry infinito no caminho principal.
- **Com stdout truncado** (`| head`): o perfil é dominado por
  `prepareStackTrace` + regex de redação (token) + escrita em stream —
  o logger, sob uma tempestade de erros de EPIPE escrita-recusada, consome
  o loop e **faminta os timers** (inclusive o de saída forçada), girando a
  ~100% de um núcleo. Com stdout saudável, o mesmo boot fica **ocioso**
  (0 ticks em 3 s com login pendente em servidor mudo local).
- Login pendente (servidor local mudo via `/etc/hosts` no namespace):
  processo vivo e ocioso aguardando socket/TLS — é espera de rede, não spin.

## Correções aplicadas (escopo de consolidação)

1. **Logger protegido:** escritas envolvidas em try/catch — stream fechado
   não derruba nem gira o processo (teste com stdout destruído: 300 erros +
   saída limpa). O backstop de shutdown volta a disparar.
2. **Redação com teto:** trecho >8192 caracteres é truncado **antes** das
   regexes; o trecho mantido continua redigido (segredo no início é
   substituído; além do corte é descartado, não vazado).
3. **`destroy` limitado no shutdown:** corrida de 5 s entre `client.destroy()`
   e prosseguir — login pendente não segura mais o encerramento; o timer de
   saída forçada existente segue como backstop. SIGTERM durante login
   pendente (ensaio): saída completa em ~5 s, lock liberado (probe `free`).

## Política de retry (estado real, sem camadas novas)

| Camada | Dono | Comportamento |
| --- | --- | --- |
| REST por requisição | discord.js (`rest.retries: 2`, timeout 15 s configurados) | Falha transitória de requisição isolada tem retry da lib; 429 respeita `retry_after` |
| Gateway/reconexão | discord.js | Reconnect/backoff internos da lib durante operação; heartbeat/acks são dela |
| Boot (login inicial) | SionixBot | **Sem retry próprio**: falhou → log claro → exit 1 (supervisor externo pode reiniciar); credencial permanentemente inválida não é martelada em loop |
| Jobs | Job runner do produto | Transitório (429/5xx/rede): pending com backoff exponencial + `retry_after`; permanente: failed + alerta na 1ª→terminal |

Nenhuma camada agressiva nova sobre a lib; nenhum busy loop observado após
as correções nos cenários ensaiados (CPU ociosa com login pendente; falha
rápida sem rede; SIGTERM limitado).

## Classificação de falhas (resumo operacional)

- **Permanente:** runtime fora da faixa, token ausente/placeholder, lock ocupado, config inválida → recusa imediata com código `SB-*`.
- **Transitória:** DNS/rede/5xx/429 — boot falha rápido e sai (supervisor decide); em operação, libs fazem retry/backoff dentro dos tetos acima.
- **Desconhecido:** ação externa já enviada sem confirmação — nunca afirmada como sucesso/fracasso (semântica preservada das fases anteriores).

## Limites

Cancelamento cooperativo do login subjacente não é prometido (a corrida limita
a **espera** do shutdown, não cancela a operação interna da lib); efeitos já
enviados ao Discord não são cancelados pelo encerramento. Reconnect de longa
duração com rede intermitente real não foi ensaiado (sem egress por desenho).
