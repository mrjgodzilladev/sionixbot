# PRODUCTION_DISTRIBUTION_REPORT — GOV-SIONIX-013 (Etapa G)

Builder: `scripts/package-production.js` (dev-only; não vai no pacote).
Artefato **local experimental**: `artifacts/sionixbot-production.tar.gz`
(base `be8b8e9` + alterações GOV-013 não commitadas — `PACKAGE_INFO.json`
registra HEAD, `treeDirtyAtBuild`, hashes de entrada, versões e comandos).
Não é release; a distribuição oficial será regenerada da árvore aprovada.

## Inventário (108 payloads, 116.446 bytes; candidato dev: 159 arq./186.983 B) — regenerado pós-V4 (M3) com docs/hospedagem.md e links do README incluídos

Inclui: `dist/` completo, `web/`, `package.json` de produção (sem
`prestart`/devDeps; scripts só `start/demo/doctor/data/commands:register`),
`package-lock.json`, `.env.example`, `config.example.json` (exigido em
runtime — pegado no ensaio, ver abaixo), `LICENSE`, `README.md`,
`MIGRATION_GUIDE.md`, `docs/{migracao,permissoes,configuracao,privacidade,
retencao,dashboard,autenticacao,hospedagem}.md`, `PACKAGE_INFO.json`,
`SHA256SUMS`, `sbom.cyclonedx.json`.
Exclui estruturalmente: `qa-engine/`, `test/`, `e2e/`, `scripts/` de dev,
`.env`, bancos/WAL/SHM/outbox/backups (o builder **aborta** se qualquer um
passar pela allowlist).

## Integridade e SBOM

- `SHA256SUMS` (payloads ao final; verificado por `sha256sum -c`:
  0 divergências) + sidecar `.tar.gz.sha256` fora do tar.
- SBOM CycloneDX via `npm sbom --omit=dev --package-lock-only` (do lockfile,
  sem ferramenta nova). SHA-256 = correspondência com hash conhecido,
  **não** autoria — assinatura permanece decisão futura (Etapa G 11.8).

## Validação do pacote real (diretório vazio, só produção)

| Passo | Resultado |
| --- | --- |
| Extrair + `sha256sum -c` | ✅ 0 divergências |
| `npm ci --omit=dev --ignore-scripts` | ✅ 26 pacotes; **`tsc` ausente** confirmado |
| Doctor com fixture (DATA_DIR + DB criado offline) | ✅ exit 0, 6 checks OK |
| `data-cli` report/backup/restore | ✅ exit 0, contagens conferem |
| Migração legada 2.1.0→pacote (ensaio E-02 sobre dist do pacote) | ✅ contagens iguais, jobs legados, restore v0 |
| Boot sem token | ✅ recusa pré-rede com mensagem clara (exit 1) |
| Studio demo loopback | ✅ HTTP 200, encerrado limpo |
| Resíduos | apenas `-wal` vazios de aberturas WAL (conteúdo íntegro) |

**Bug pego pelo ensaio (corrigido):** a 1ª montagem omitiu
`config.example.json` (requerido por `guild-settings.js`/`config.js`) →
`MODULE_NOT_FOUND` no boot/demo. Allowlist corrigida e pacote regenerado;
lição registrada: pacote de produção só se prova extraído, nunca pelo repo.

## Comandos por perfil (resumo p/ docs)

- Produção: `npm ci --omit=dev --ignore-scripts` → `npm run doctor` → `npm start`.
- Desenvolvimento: `npm ci --ignore-scripts` → `npm run build` → `npm test`.
Nunca depender de `prestart`/build no perfil de produção (manifesto dedicado).
