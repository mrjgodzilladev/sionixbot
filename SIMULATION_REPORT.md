# SIMULATION_REPORT — simulações do QA Engine (GOV-SIONIX-010)

Fonte executável: `qa-engine/scenarios.js` via `test/qa-engine.test.js` e via
runner standalone (`artifacts/qa-engine-report.json`, local).
Ambiente: Node v26.13.1, SQLite em memória, relógio virtual determinístico,
ids sintéticos sequenciais. Nenhuma chamada ao Discord real.

## Cenários executados nesta etapa (10 INT + 2 auxiliares do engine, todos PASS)

| ID | Simulação | Resultado observado |
| --- | --- | --- |
| SYN-INTENTS | Intents: sem MessageContent, `content=''`; sem GuildPresences, `presence=null` | Contrato de intents modelado fielmente (o INT-03 real — boot — segue NOT_RUN na matriz) |
| INT-23 | Comando `lock` real (prefixo) sobre o simulador, com deny pré-existente do @everyone | Lock registra `previous='false'`; unlock restaura o deny e limpa o registro |
| INT-26 | `podePunir` real: moderador vs. protegido; dono vs. protegido (bot 10 < 11); controle positivo | Negativas nos dois sentidos de hierarquia; positivo permitido |
| INT-29 | Revogação por overwrite deny em um canal | Efetiva só naquele canal; demais canais mantêm a permissão |
| INT-33 | Settings A/B distintos + revisão obsoleta | Isolamento total; escrita velha recusada (409 do produto) |
| INT-34 | Tickets mesmo usuário em A e B; duplicado na mesma guild | 1 aberto/guild; duplicado recusado pelo índice único parcial |
| INT-38 | Warn em A não aparece em B | Escopo por `guild_id` íntegro |
| INT-39 | Jobs A/B com `due_at` distintos | Claim respeita ordem temporal preservando contexto |
| INT-43 | Lease expirado (retry de claim) | Reenfileira e reivindica com `attempts=2` |
| INT-46 | `messageCreate` real (AutoMod) com `delete()` falhando 50013 | DM sem falsa afirmação de remoção + alerta no canal de logs (o seam é o handler, não o envio genérico) |
| INT-49 | Auditoria com SQLite falhando → outbox → replay | Enfileira minimizado; replay reconcilia exatamente 1 registro |

Cenários auxiliares do engine (sem ID INT): ack de interação expira em 3 s sem
`deferReply` e se mantém com defer (SYN-ACK); cleanup dry-run não muta e o
autorizado remove só recursos `qaCreated` (SYN-CLEANUP).

## O que as simulações NÃO provam

- Nada sobre gateway/REST reais, rate-limits do Discord, latência de rede ou
  comportamento do cliente oficial — para isso existe a matriz real
  (`DISCORD_INTEGRATION_MATRIX.md`, 50 cenários NOT_RUN/PENDING).
- O simulador modela os seams consumidos pelo produto (fetchers, permissões
  efetivas, ack, conteúdo/presença por intent); comportamentos fora desses
  seams não são evidenciados aqui.

## Determinismo

Duas construções do mundo produzem ids e estruturas idênticos (teste dedicado);
o relógio virtual só avança sob demanda, então replay da evidência é reproduzível.
