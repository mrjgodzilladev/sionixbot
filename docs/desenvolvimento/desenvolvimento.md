# Desenvolvimento e contribuição

## Estrutura (mapa rápido)

- `src/` — código do bot (CommonJS compilado para `dist/` via TypeScript gradual). Núcleo em `src/core/` (store/SQLite, fila de jobs, auditoria+outbox, lock de instância, Doctor/Support em `src/doctor.js`/`src/support-report.js`).
- `src/commands/` — os 39 comandos por categoria; `src/modules/` — tickets e sorteios; `src/events/` — handlers com política única de autorização.
- `web/` — assets do Studio; `src/web/` — servidor/demo.
- `qa-engine/` — simulador determinístico + contratos locais + executor guardado (desenvolvimento/teste; nunca importado pelo runtime).
- `test/` — suíte offline (fixtures sintéticas); `scripts/` — benchmarks, cobertura, runner, builder de pacote e harness de exclusão sintética (fora do pacote de produção).
- `docs/` — este Knowledge Center + guias operacionais; relatórios técnicos de fase ficam na raiz.

## Stack e pisos

Node 22.18+/24.x/26.13.1+ (referência 26.13.1) · discord.js 14 (lockfile) · SQLite via `node:sqlite` (adaptador central em `core/sqlite-adapter.js`) · TypeScript apenas como compilador (sem dependência em runtime).

## Fluxo local

```bash
npm ci --ignore-scripts
npm run build
npm test            # offline, sem token (portável: runner adapta a flag por versão)
npm run test:e2e    # Studio demo (Playwright)
npm run qa:engine   # simulador/contratos locais
npm run doctor      # diagnóstico da instalação local (não altera dados)
```

Detalhes e fronteiras (simulado × contrato × real) em [Testes e QA](./testes-qa.md).

## Convenções que importam

- Nada de token/credencial real em teste, fixture ou docs; segredos sintéticos devem ser obviamente falsos.
- Arquivos sob `test/` são **executados** pelo runner — harnesses executáveis standalone ficam em `scripts/`.
- O motor de exclusão sintético (`scripts/privacy-erasure-apply.js`) não ganha entrypoint em `src/` nem vai para o pacote de produção sem deliberação própria.
- Mudança pequena e focada; sem dependência nova sem justificativa; respostas ao usuário sempre verdadeiras (nada de “concluído” quando uma etapa falhou).
- Matriz de compatibilidade antes de afirmar suporte: pisos exatos testados, não majors presumidas.

## Critérios de aceitação de uma mudança

Suíte verde nas linhas afetadas (ou justificativa), typecheck, e2e quando tocar o Studio, documentação atualizada no mesmo passe quando o comportamento mudar, e nenhuma operação externa (Discord real, push) sem autorização específica.
