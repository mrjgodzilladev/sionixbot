# Contribuindo

Use Node.js 26.13.1 e npm 12.2.3. Prepare o checkout com `npm ci --ignore-scripts` e rode `npm run typecheck`, `npm test` e `npm run build`.

Para testar permissões, use adaptadores falsos e SQLite temporário. Abra alterações pequenas e informe os comandos de validação que executou. Use exemplos fictícios em issues. Relate problemas confidenciais conforme [SECURITY.md](SECURITY.md).

Validação completa antes de propor uma mudança:

```bash
npm run typecheck
npm test
npm run test:e2e          # Studio (demo, dados fictícios)
npm run build
npm audit --audit-level=high
# benchmarks (opcional, sintéticos): npm run benchmark
# cobertura (Node V8, sem dependências): NODE_V8_COVERAGE=./coverage npm test && node scripts/coverage-report.js ./coverage
```

Para mudanças no Studio, execute `npm test` e `npm run test:e2e`. No CachyOS, use `env CHROMIUM_BIN=/usr/bin/chromium npm run test:e2e`. Os testes usam adaptadores fictícios e SQLite temporário. Registre a operação de retomada em [IMPLEMENTATION-STATUS.md](docs/IMPLEMENTATION-STATUS.md).

Diretrizes curtas: mudanças pequenas e focadas; sem dependências novas sem justificativa; respostas ao usuário sempre verdadeiras (nada de “foi concluído” quando uma etapa falhou); segredos nunca em logs, issues ou capturas.
