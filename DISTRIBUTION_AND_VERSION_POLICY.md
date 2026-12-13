# DISTRIBUTION_AND_VERSION_POLICY — GOV-SIONIX-012 (Etapa O)

## 1. Estado atual (verificado)

- Sem GitHub Releases e sem tags (`git tag -l` vazio; `gh release list` vazio);
  distribuição = tarball local `artifacts/` (159 arquivos, SHA-256 no manifesto).
- `package.json`: versão 3.0.0, MIT declarada; **LICENSE existe na candidata,
  não na `main` (default)** → GitHub não detecta licença hoje (E-10).
  Metadados faltando: `repository`, `homepage`, `bugs` no package.json.
- Canal único misturando: runtime + testes + QA Engine + e2e + docs — pesado
  e confuso p/ usuário final (mas correto como fonte única de desenvolvimento;
  não se remove ferramenta do repo por estética).

## 2. Proposta de canais (decisão do mantenedor na Fase 6; nada criado aqui)

| Canal | Artefato | Para quem | Garantia |
| --- | --- | --- | --- |
| **Stable** | GitHub Release `vX.Y.Z` (tag só no release aprovado): asset `sionixbot-<versão>-user.tar.gz` c/ `dist/` pré-compilado, lockfile, `SHA256SUMS`, CHANGELOG do ciclo, SBOM | Iniciantes/hosts que não compilam | Instalação produção provada (corrige E-03) |
| **Preview** | Tarball da branch candidata c/ rótulo explícito no nome/site | Early adopters/operadores técnicos | “Candidata, não estável” no artefato e na página |
| **Development** | Git (branch `feature/sionixbot-v2` hoje) | Desenvolvedores | Fonte completa incl. QA Engine/testes |

- Identificação da versão **dentro** do pacote: `package.json` já traz;
  acrescentar `VERSION.txt` igual na raiz do asset (barato, à prova de zip mal-extraído).
- Semver aplicado ao produto: `MAJOR` quando schema/API exigir migração
  operacional (ex.: schema v8 com quebra), `MINOR` features compatíveis,
  `PATCH` correções. Breaking do schema **não** se esconde em patch.
- Compatibilidade declarada por release: matriz Node × schema × discord.js
  (hoje discorda da realidade em Node 22/24 — Fase 1 corrige antes de rotular).

## 3. Integridade e autenticidade (não confundir)

- **Integridade**: `SHA256SUMS` por asset (adotado localmente; publicar junto).
- **Autenticidade**: assinatura do `SHA256SUMS` — opções proporcionais:
  chave GPG do mantenedor publicada em ≥2 lugares, ou minisign. Exige decisão
  de custódia/rotação da chave: **Fase 6, não improvisar aqui**.
- **SBOM**: `npm sbom --sbom-format=cyclonedx` a partir do lockfile, gerado no
  release (custo ~zero, sem dependência nova). Útil p/ empresa auditar deps.
- **Reprodutibilidade**: lockfile é a âncora; hosts que descartam lockfile
  (SquareCloud default) derivam versões — o guia do host deve mandar incluir.

## 4. O asset de usuário (conteúdo proposto)

Incluir: `dist/`, `web/`, `package.json`, `package-lock.json`, `.env.example`,
`config.example.json`, `LICENSE`, `README` curto de instalação, `CHANGELOG`,
guias operacionais essenciais, `SHA256SUMS`, `VERSION.txt`.
Excluir do asset (não do repo): `test/`, `e2e/`, `qa-engine/`, `scripts/` de
benchmark/cobertura, relatórios de fase, `node_modules/`, `data/`, `artifacts/`.
Ganho concreto: boot produção sem `typescript` (resolve E-03) e zip auditável.
Caveat obrigatório: via `npm start`, o script `prestart` (build) volta a
exigir `tsc` — o guia do asset deve usar `node dist/index.js` (START direto)
ou o asset remove/substitui o `prestart`; sem isso o ganho não se realiza.

## 5. Gates de release (resumo; matriz completa no roadmap)

Tag/release só com: suíte+CI verdes no commit exato, instalação produção
limpa ensaiada, matriz de compat publicada, LICENSE na default branch,
notas de versão com schema/compat (o que muda p/ dados), checksums (+SBOM),
rollback documentado, e — para a 3.0.0 especificamente — integração real
autorizada executada (INT reais), **sem waiver para o rótulo estável**; um
aceite formal em contrário só pode valer para o beta controlado e deve ser
público.
Nenhum destes passos foi executado nesta etapa.
