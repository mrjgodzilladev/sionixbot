# GOV-SIONIX-009 — Estabilização da CI e preparação da integração real

Registro **local** (pós-commit, não versionado nesta rodada): documenta o que
foi publicado, o que permanece local e o que ainda não foi executado.
Autorizações do mantenedor: correção da CI + commit/push só em
`feature/sionixbot-v2`; encerramento da PR #1 como substituída (sem excluir a
branch); preparação de duas guilds de teste (execução da matriz aguarda
autorização específica separada). Sem merge/release/main/force.

## Causa-raiz do E2E (V4-CI-02)

O teste mobile “resposta atrasada…” fazia uma leitura imediata
`menu.isVisible()` durante o boot: no layout mobile o botão só aparece depois
que `start()` carrega guilds/sessão; sob latência de CI a leitura era
falso-negativa, o menu nunca abria e o clique no link estourava o timeout.
Reproduzido determinística e isoladamente com `/api/guilds` atrasado em 2 s:
lógica antiga **falha**, lógica nova **passa**. É defeito de sincronização do
teste (não do produto — a UI oculta o menu até conhecer as guilds, por
desenho). O run de push do mesmo código passou por timing; o de PR, não.

## Correção e estabilidade (V4-CI-01/03)

`e2e/studio.spec.js` (+9/−2): os dois testes de navegação aguardam uma condição
real de prontidão — `expect.poll(link visível || menu visível)` — antes de
interagir (desktop: link direto; mobile: menu). Nenhuma asserção removida,
nenhum timeout aumentado, nenhum retry adicionado (config segue workers=1,
retries padrão 0): sucesso é de primeira tentativa.

Repetições locais: teste afetado **20/20** (10× desktop + 10× mobile),
teclado 20/20, suíte Playwright completa 8/8 (×2), unitários 107/107.

## Commit, push e CI remota

- Commit: **`ed235b59e86d57916f01dcfd7cd4d18780db5e23`**
  `test: stabilize Studio navigation readiness in E2E tests`
  (4 arquivos, +269/−2: `e2e/studio.spec.js`, `DISCORD_INTEGRATION_PLAN.md`,
  `DISCORD_TEST_ENVIRONMENT.md`, `DISCORD_INTEGRATION_MATRIX.md`).
- Push normal fast-forward `8d7cbbb..ed235b5` (sem force). Remoto v2 = `ed235b5`;
  `main` inalterada (`be2bbf3`); nenhuma tag/branch alterada além da autorizada.
- CI evento **push** run 49045633767: **SUCCESS** (43 s).
- CI evento **pull_request** run 49045638799: **SUCCESS** no HEAD `ed235b5`
  (o workflow roda sobre o merge sintético da PR; headSha conferido igual ao
  da branch). Todas as verificações aplicáveis aprovadas nos dois eventos.

## Distribuição regenerada

- `artifacts/sionixbot-candidate.tar.gz` — 143 arquivos, SHA-256
  `96c5f887c802ded2f2e5deb74e0a5e1c8b2ac9db4a3aa94f93e78f951019b54e`
  (= árvore do commit `ed235b5`, sem relatórios internos nem artefatos locais).
- Manifesto `artifacts/sionixbot-candidate.manifest.txt` (143 payloads + hash do tar);
  `sha256sum -c` verde no repo (dentro da extração, só a linha autorreferente do tar difere).
- Instalação limpa do tar novo: `npm ci` (0 vulns) + build + **107/107 testes**.
  Relação: commit `ed235b5` → árvore → pacote → SHA-256 → validação.

## PR #1 encerrada

Ancestralidade reverificada (`8b3a713` ancestral direto de `ed235b5`; zero
commits exclusivos). PR #1 **fechada como substituída pela PR #2** com
comentário explicativo; branch `feature/sionixbot-modern-v1` **preservada**
(remoto intacto). PR #2 permanece OPEN em `ed235b5`.

## Preparação da integração real (sem executar)

- `DISCORD_TEST_ENVIRONMENT.md`: duas guilds descartáveis (A funcional,
  B isolamento), estrutura de canais/cargos proposta, permissões mínimas
  (sem Administrator como padrão), variáveis exatas do `.env.example`,
  redirect OAuth e separação de ambientes (banco/token/sessões exclusivos de teste).
- `DISCORD_INTEGRATION_MATRIX.md`: 50 cenários em 6 grupos (infra, produto,
  moderação, segurança, isolamento multi-guild, resiliência), todos
  `NOT_RUN`, com modelo de registro obrigatório por cenário.
- Nenhum bot foi iniciado, nenhum comando foi registrado remotamente e
  nenhuma comunidade real foi acessada nesta etapa.

## Governança

- **SEC-HIST-01R OPEN**: rascunho local preservado em
  `artifacts/GITHUB_SUPPORT_REQUEST.txt` (gitignored, não enviado); mantenedor
  encaminha manualmente. Nenhuma reescrita nova; objetos não recuperados.
- **F1-RET-02:** política aprovada como diretriz (ver `docs/retencao.md`);
  implementação/ativação de expurgo **não autorizadas**; risco de crescimento
  documentado e monitorado pelo diagnóstico, sem encerramento artificial.
- Relatórios pós-commit (este arquivo e atualizações congêneres) permanecem
  **locais**, aguardando autorização para publicação em commit futuro.

## Estado final

Working tree: `GOV-SIONIX-009.md` + ajustes locais de relatórios (não
commitados). Publicado: `8d7cbbb` + `ed235b5` na `feature/sionixbot-v2`,
CI verde nos dois eventos, PR #2 OPEN, PR #1 CLOSED (substituída), `main`
intocada. Próximo passo requer autorização específica: execução da matriz de
integração real (e, antes dela, merge/release continuam proibidos).
