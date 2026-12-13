# Testes e QA Engine

## Camadas (não misture as evidências)

| Camada | O que prova | O que NÃO prova |
| --- | --- | --- |
| Unitários/integração offline (`npm test`) | Lógica, banco temporário, concorrência entre processos locais, Doctor/Support/privacidade sintética | Nada sobre o Discord real |
| Playwright demo (`npm run test:e2e`) | Studio demo no navegador (dados fictícios) | OAuth real, proxy, Discord |
| QA Engine (`npm run qa:engine`) | Simulador determinístico (permissões/hierarquia/intents), contratos REST/Gateway **locais** em loopback, executor guardado | Transporte real, rate limits reais |
| Matriz de compatibilidade (containers) | Node 22.18+/24/26 exercitando install/build/suíte | Windows/macOS/ARM, hospedagens reais |
| Integração real | — | **NOT_RUN**: matriz INT real de 50 cenários classificada, ainda não executada (exige autorização + guilds descartáveis) |

## QA Engine em 30 segundos

`qa-engine/` simula guilds/canais/cargos/membros com relógio virtual e injeção de falhas; `rest-contract.js` sobe um servidor HTTP **só em loopback** que imita erros/rate-limits do Discord (com `retry_after` em segundos, como na API real); o executor oficial tem o transporte live **bloqueado por construção** nesta build. Veredictos são honestos por desenho: PASS só com saída observada — o resto é `NOT_RUN`/`BLOCKED` declarado.

## Regras para novos testes

- Fixtures sintéticas, SO temporários, portas efêmeras; suíte deve rodar **sem rede externa** (validado também em container `--network none`).
- Scripts auxiliares executáveis **não** vão para `test/` (o runner executa todo `.js` ali) — use `scripts/`.
- Teste de permissão sob root pode pular com justificativa (root ignora bits); cancelado nunca é maquiado de skip.
- Nada de token real, self-bot ou registro remoto em teste, em hipótese alguma.
