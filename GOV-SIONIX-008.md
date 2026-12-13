# GOV-SIONIX-008 — Consolidação, publicação da candidata e validação externa

Registro local (pós-commit; alterações posteriores a esta nota permanecem não
commitadas até nova autorização). Decisões do mantenedor registradas na
autorização GOV-SIONIX-008: commit+push somente em `feature/sionixbot-v2`;
política de retenção aprovada como diretriz (sem exclusão automática);
pedido ao GitHub Support encaminhado manualmente pelo mantenedor;
preparação de ambiente Discord de teste autorizada (execução requer
autorização específica); PR #1 a encerrar depois como substituída pela PR #2.
**Sem** autorização para merge, release, alteração da main, nova reescrita de
histórico, exclusão de dados ou uso de produção.

## Operações realizadas

| Operação | Resultado |
| --- | --- |
| Revisão final de segurança pré-commit | Varredura de padrões nos 100 arquivos do commit: apenas fakes sintéticos (`AAAA…`, `mfa.payloadvaluehere`) em testes; nenhum segredo real. `.gitignore` conferido com `git check-ignore` (artifacts/, node_modules/, dist/, data/, test-results/, coverage/, .env). Hashes históricos completos ausentes dos relatórios do commit (truncados). |
| Validação pré-commit | typecheck · build · 107/107 · Playwright 8/8 · audit 0 · cobertura final linhas 81,4% / funções 78,2% (suíte de 107) |
| Pacote candidato (regenerado pós-política) | `artifacts/sionixbot-candidate.tar.gz` (141 arquivos) SHA-256 `04114875859f6017ac8406c46e81fadd17b114f9d73c9311828b382605d6d48f`; manifesto com 141 payloads + hash do tar, `sha256sum -c` verde; instalação limpa extraída: ci (0 vulns) + build + 107/107 |
| **Commit** | **`8d7cbbb279215400674131950f76335781a10c46`** em `feature/sionixbot-v2` — 100 arquivos, +6772/−331; mensagem `feat: stabilize and professionalize SionixBot 3.0.0` |
| **Push** | Normal (fast-forward `2358634..8d7cbbb`), sem force; remote `origin` = repo autorizado |
| Verificação pós-push | Remote `v2` = `8d7cbbb`; `main` inalterada (`be2bbf3`); PR #2 headRefOid = `8d7cbbb`, OPEN |
| **CI remota (evento push)** | Run **49044375458 — SUCCESS** (42 s): ci, typecheck, test, Playwright install, e2e, build, syntax, audit ✓ https://github.com/mrjgodzilladev/sionixbot/actions/runs/49044375458 |
| **CI remota (evento PR)** | Run **49044379484 — FAILURE** apenas no teste e2e mobile “resposta atrasada…” (timeout de clique: menu ainda oculto sob latência de CI; flake de timing do teste, passou no run de push e localmente 2×). Correção local pronta (ver abaixo) aguardando autorização de novo commit |

## Correção proposta (não commitada — aguarda autorização)

Diff local único: `e2e/studio.spec.js` (+9/−2) — os testes de teclado e de
resposta atrasada passam a aguardar `link visível OU menu visível`
(`expect.poll`) antes de interagir, eliminando a corrida com o boot do
Studio sob latência. Validado localmente: Playwright 8/8 (2 execuções).
Não é defeito de produto (o run de push do mesmo commit passou; o comportamento
do menu é o projetado). Próximo passo com autorização: commit
`test(e2e): stabilize studio navigation waits` + push → CI deve ficar verde
nos dois eventos. O pacote/manifesto serão regenerados nesse momento.

## Política de retenção (aprovada como diretriz)

Texto integral em `docs/retencao.md` (atualizado nesta etapa): prazos por
categoria (jobs terminais 90d; tickets fechados/sugestões/enquetes/sorteios
12m; histórico de moderação 24m; avisos permanência+12m condicionado a
mecanismo confiável de saída), exceções obrigatórias, rotação de backups
(7 diárias/4 semanais/3 mensais + teste mensal, fora do diretório operacional,
com reaplicação após restauração), retenção automática **desabilitada** e
nenhuma exclusão sem autorização específica com dry-run+backup+testes.
**F1-RET-02:** aprovação concluída; implementação/ativação **não** autorizadas.

## Privacidade histórica (SEC-HIST-01R — OPEN)

Rascunho preservado localmente em `artifacts/GITHUB_SUPPORT_REQUEST.txt`
(fora do Git, verificado com `git check-ignore`): descreve blobs de teste do
mantenedor, ausência de credenciais e pedido de purge com confirmação 404.
Não foi enviado. Remediação de refs/clones ≠ expurgo de objetos ≠ aceitação
formal de risco — mantenedor encaminha e apresenta a resposta para nova
deliberação.

## PRs

- **PR #2** (candidata): OPEN, head `8d7cbbb` (3 commits à frente da `main`:
  `8b3a713` → `2358634` → `8d7cbbb`). URL: https://github.com/mrjgodzilladev/sionixbot/pull/2
- **PR #1** (modern-v1 → main): OPEN, head `8b3a713`. Verificado por ancestralidade:
  `8b3a713` é ancestral direto da candidata (a PR #2 contém tudo da #1 e mais) —
  encerrá-la como substituída **não perde alterações**. Comentário de
  encerramento sugerido (não postado): “Encerrando como substituída pela PR #2:
  a branch feature/sionixbot-v2 contém esta branch integralmente (8b3a713 é
  ancestral direto) acrescida das Fases 1–4 da iniciativa Quality & Experience
  (commit 8d7cbbb). Nenhuma alteração desta PR é perdida. Obrigado pela base.”

## Integração real com Discord

Preparação documentada em `DISCORD_INTEGRATION_PLAN.md` (incl. roteiro prático
passo a passo e modelo de registro por cenário). Status: **PENDING** — aguarda
aplicação/guild descartáveis do mantenedor e autorização específica de execução.
Nenhum acesso externo foi feito.

## Pendências do mantenedor

1. Autorizar novo commit com a correção do e2e (+ push) para zerar a CI da PR.
2. Encaminhar o pedido ao GitHub Support (SEC-HIST-01R) e apresentar a resposta.
3. Disponibilizar aplicação/guild de teste e autorizar a matriz real.
4. Encerrar a PR #1 com o comentário acima (quando aprovar).
5. Deliberação final de merge/release somente após CI verde nos dois eventos,
   integração real aprovada e decisões 2–3 registradas.

## Estado final

Working tree: apenas `e2e/studio.spec.js` e `DISCORD_INTEGRATION_PLAN.md`
modificados localmente (correção proposta + roteiro), além deste relatório —
todos **não commitados**, aguardando autorização. Pacote/manifesto atuais
correspondem ao commit publicado `8d7cbbb` (a correção proposta exigirá
regeneração quando autorizada).
