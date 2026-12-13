# DISCORD_AUTOMATION_REPORT — automação de integração (GOV-SIONIX-010)

## O que existe hoje (automatizado, offline)

| Camada | Ferramenta | Cobertura |
| --- | --- | --- |
| Unitário/integração sintética | `node --test` (116 testes) | comandos (smoke dos 39 + comportamento), tickets, moderação, jobs, SQLite, outbox, lifecycle, Studio HTTP |
| QA Engine | `qa-engine/` + `test/qa-engine.test.js` | simulador determinístico, preflight, runner com vereditos honestos, 11 executores INT |
| Navegador (demo) | Playwright (`e2e/`, 8 testes) | Studio demo: fluxo, responsivo 320–1920, teclado, resposta atrasada, temas |
| Benchmarks | `scripts/benchmark*.js`, `scripts/stability-phase4.js` | núcleo, cargas 100–5000, soak 6.000 jobs |
| Cobertura | V8 nativo via `scripts/coverage-report.js` | linhas 81,4% · funções 78,2% (branches: não produzidos) |

## O que está preparado, mas deliberadamente NÃO automatizado sem autorização

- Login/gateway reais, registro remoto de comandos, OAuth com conta real,
  provisionamento das guilds de teste via API (criar guild/canais/cargos por
  API exige token de usuário ou bot já convidado — fora do escopo seguro).
- O QA Engine implementa apenas as **guardas** desse caminho
  (`assertRealModeAuthorized`, `assertBotIdentity`, `assertGuildAllowed`):
  nenhum executor autenticado existe, por desenho.

## Classificação dos 50 cenários (resumo)

- **Sintéticos locais: 44** — executáveis por adaptadores/SQLite temporário;
  11 já executam no QA Engine, demais evidenciados pelas suítes por fase.
- **Reais automatizáveis: 6** — INT-01 (login/gateway), INT-02 (registro),
  INT-04 (prefixo), INT-05 (SIGTERM), INT-07 (Studio boot), INT-41 (guild sem
  o bot) — todos `NOT_RUN` aguardando aplicação/guilds de teste autorizadas.
- **Contrato:** validado localmente para os 39 comandos (limites de payload
  da API) no teste `contract` do engine — não confundir com registro real.
- **Bloqueados:** nenhum cenário é estruturalmente bloqueado; a matriz real
  inteira aguarda a autorização de execução (ambiente), não capacidade técnica.

### Correção do INT-41

A redação anterior (“comandos/Studio não enxergam guild não autorizada”)
confundia ausência com isolamento. Corrigido na matriz: com o bot **fora** da
guild B, o verificável é que ele não a lista nem atua nela — comportamento
distinto dos testes sintéticos de isolamento INT-33…40 (bot presente nas duas).

## Automação futura sugerida (após autorização específica)

1. Provisionar guilds A/B via API com a aplicação de teste (conta dona),
   registrar comandos só nas guilds da allowlist, executar INT-01…07.
2. Rodar a matriz de produto/moderação com contas de teste descartáveis,
   coletando evidências redigidas por cenário.
3. Repetir boot/restart e revogações (INT-29/42–50 reais onde aplicável);
   cenários destrutivos raros continuam sintéticos, identificados como tal.
4. Promover a CI a executar também a suíte sintética do QA Engine
   (já roda dentro de `npm test`).
