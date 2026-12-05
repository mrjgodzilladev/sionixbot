# Contribuindo

Use Node.js 26.13.1 e npm 12.2.3. Prepare o checkout com `npm ci --ignore-scripts` e rode `npm run typecheck`, `npm test` e `npm run build`.

Para testar permissões, use adaptadores falsos e SQLite temporário. Abra alterações pequenas e informe os comandos de validação que executou. Use exemplos fictícios em issues. Relate problemas confidenciais conforme [SECURITY.md](SECURITY.md).

Para mudanças no Studio, execute `npm test` e `npm run test:e2e`. No CachyOS, use `env CHROMIUM_BIN=/usr/bin/chromium npm run test:e2e`. Os testes usam adaptadores fictícios e SQLite temporário. Registre a operação de retomada em [IMPLEMENTATION-STATUS.md](docs/IMPLEMENTATION-STATUS.md).
