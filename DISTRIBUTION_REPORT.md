# DISTRIBUTION_REPORT — candidata local (Fase 4)

> Pacote **local** de validação. Gerá-lo não autoriza publicar, commitar ou
> distribuir externamente. Nenhum push/commit foi feito.

## Artefato

- Arquivo: `artifacts/sionixbot-candidate.tar.gz` (**143 arquivos**; regenerado no GOV-SIONIX-009 a partir de `ed235b5`, hash `96c5f887…`) — regenerado após a auditoria final (manifesto anterior omitia a última linha da lista, `web/studio.js`; corrigido e reverificado com `sha256sum -c`)
- Manifesto: `artifacts/sionixbot-candidate.manifest.txt` (SHA-256 por arquivo + do arquivo)
- Conteúdo: código-fonte (`src/`, `web/`), `scripts/`, `test/`, `e2e/`, `docs/`
  de usuário, `README.md`, `LEIA-ME.txt`, `LICENSE`, `CHANGELOG.md`,
  `CONTRIBUTING.md`, `SECURITY.md`, guias (`docs/`), `package.json`, `package-lock.json`, `tsconfig.json`,
  `.env.example`, `config.example.json`, `.github/workflows/ci.yml`.
- **Fora do pacote (proposital):** `node_modules/`, `dist/` (o `prestart` compila),
  `data/` (bancos/WAL/SHM/outbox), relatórios internos da iniciativa e artefatos
  locais (`artifacts/` exceto esta distribuição, screenshots, `test-results/`).

## Inspeção de segurança do conteúdo

- Lista do tar conferida contra padrões proibidos (`.env` real, `*.db`, `*-wal`,
  `*-shm`, outbox/quarentena, transcrições, cookies/sessões, `node_modules/`):
  **nenhum encontrado**.
- Varredura de padrões de segredo nos 141 arquivos: únicos hits são fakes
  sintéticos óbvios (`AAAA…`) dos testes de redação em `test/phase1-lifecycle.test.js`
  e `test/phase3-ux.test.js`. Nenhum token/credencial real.
- `.env.example` e `config.example.json` contêm apenas placeholders.

## Instalação limpa validada (ambiente isolado)

Extraído em diretório temporário **sem** `node_modules`, configs ou caches locais:

```
npm ci --ignore-scripts   # 0 vulnerabilidades
npm run build             # OK
npm test                  # 103/103
demo boot http://127.0.0.1:3861/ → HTTP 200
```

Importação legada também validada no ambiente limpo (`IMPORT_LEGACY_CONFIG=1`
com `config.json` sintético → settings persistidos por guild; ver
`MIGRATION_GUIDE.md`).

## CI remota — proposta (não executada)

Workflow revisado (`.github/workflows/ci.yml`): actions fixadas por SHA,
`persist-credentials: false`, Node 26.13.1 pinado, timeout 10 min, sem segredos.
Etapas espelhadas localmente: `npm ci --ignore-scripts` → typecheck → test →
Playwright (instala Chromium) → build → syntax/assets → `npm audit --audit-level=high`.

**Operação necessária (requer autorização específica do mantenedor):**

1. Commit candidato na branch `feature/sionixbot-v2` com os arquivos versionados
   atuais (Fases 1–4) — mensagem sugerida:
   `feat: estabiliza e profissionaliza o SionixBot 3.0.0 (Quality & Experience Fases 1–4)`
2. Push da branch (sem tocar `main`).
3. Aguardar o workflow `CI` no commit; corrigir apenas falhas reais de CI
   (sem baixar critérios), recommitar se necessário com nova autorização.
4. Só então submeter o PR #2 atualizado à votação final.

Arquivos que devem permanecer locais: `.env`, `config.json`, `data/`,
`artifacts/`, `test-results/`, `coverage/`, `node_modules/`, `dist/`
(todos já cobertos pelo `.gitignore`).
