# HISTORY_REMEDIATION_PLAN — SEC-HIST-01 (SionixBot)

Objetivo: remover do histórico Git público os blobs `data/sionix.db-wal`
(`ada17be0…`) e `data/sionix.db-shm` (`baac0fc0…`), sem alterar o conteúdo
de nenhuma árvore além dessas duas entradas. Achado em `SECURITY_REPORT.md`.

Autorização: caminho de reescrita aprovado pelo responsável na Fase 0
("Autorizar plano de reescrita"). Este documento é o plano + ensaio;
o push é o passo seguinte, após revisão.

## Escopo confirmado
- Refs afetadas: `main`, `feature/sionixbot-v2`, `feature/sionixbot-modern-v1`
  (as 3 únicas branches; são lineares e compartilham a mesma raiz).
- PRs abertos: #1 (`feature/sionixbot-modern-v1` → `main`), #2
  (`feature/sionixbot-v2` → `main`). Não serão fechados.
- Forks conhecidos: 0 (`gh api repos/...` → `forks_count: 0`).
- Tags: nenhuma. Nenhum outro objeto `.db/.sqlite/-wal/-shm` no histórico.

## Ferramenta e comando (validado via Context7 `/newren/git-filter-repo`)
Clone fresh a partir do GitHub, depois:

```bash
git filter-repo --path data/sionix.db-wal --path data/sionix.db-shm --invert-paths --force
```

- `--prune-empty auto` (padrão) poda apenas commits que ficam vazios por causa
  do filtro: somente `43e06ea` ("Delete data directory").
- O `origin` é removido por segurança; o push de retorno é explícito (abaixo).

## Ensaio executado (cópia descartável em `/tmp/opencode/reh2`, clone do GitHub)

Mapa de commits (antigo → novo):

| Antigo | Novo | Nota |
| --- | --- | --- |
| `88abb61` | `8332945` | árvore menos os 2 blobs |
| `36e13bf` | `daad6c8` | árvore menos os 2 blobs |
| `33e195e` | `d42d124` | árvore menos os 2 blobs |
| `43e06ea` | — (podado) | ficou vazio |
| `19f21c3` | `be2bbf3` | árvore idêntica |
| `69295ea` | `8b3a713` | árvore idêntica |
| `f738f37` | `2358634` | árvore idêntica |

Novos tips esperados (determinísticos — autor/datas/mensagens preservados):

| Branch | Tip atual | Tip após reescrita | Commits | Árvore do tip |
| --- | --- | --- | --- | --- |
| `main` | `19f21c3` | `be2bbf3a8b47637ffb0d0aa899cdecb897af26ae` | 5 → 4 | idêntica |
| `feature/sionixbot-modern-v1` | `69295ea` | `8b3a71347a48bddc5176b22a7edd7b4a70200021` | 6 → 5 | idêntica |
| `feature/sionixbot-v2` | `f738f37` | `235863445408ef5179faf8b68eeabda455cd23cb` | 7 → 6 | idêntica |

Verificações do ensaio (todas aprovadas):
- Para cada par antigo→novo: `ls-tree -r` excluindo `data/sionix.*` é idêntico;
  metadados (autor, e-mail, data, assunto) idênticos.
- Entradas removidas: exatamente `data/sionix.db-shm` e `data/sionix.db-wal`
  (em `88abb61`, `36e13bf`, `33e195e`).
- `git rev-list --objects --all`: nenhum `*-wal`/`*-shm`;
  `git cat-file -e` dos dois blobs: ausentes. `git fsck --full --strict`: limpo.

## Execução (após revisão/aprovação deste plano)
1. Backup de rollback: manter o clone original/mirror local antes do push.
2. No clone já ensaiado (tips conferidos acima):
   `git remote add origin https://github.com/mrjgodzilladev/sionixbot.git`
3. Push forçado **explícito das três branches** (não `--mirror`, para não
   tocar em refs não buscadas; refs `pull/*` são geridas pelo GitHub e passam
   a refletir os novos heads):
   `git push --force origin main feature/sionixbot-v2 feature/sionixbot-modern-v1`
4. Verificação no servidor: `git ls-remote origin` (tips novos),
   `gh pr view 1/2` (`headRefOid` novos), ausência dos blobs em
   `git rev-list --objects --all` a partir de clone fresh pós-push.
5. Atualizar o clone de trabalho local: fetch + reset das 3 branches locais
   para os novos tips (árvores idênticas; arquivos não rastreados preservados),
   `git reflog expire --expire=now --all && git gc --prune=now`.
6. Resíduo conhecido: objetos antigos inalcançáveis podem persistir no GitHub
   até GC/purge; se necessário, solicitar remoção via suporte do GitHub
   (fluxo oficial para dados removidos). Sem forks, não há cópias em forks.
7. Atualizar `SECURITY_REPORT.md` (SEC-HIST-01 → `FIXED`, depois `VERIFIED`
   com a evidência do pós-push) e `EXECUTION_REPORT.md`.

## Riscos e mitigação
- Hashes de todos os commits mudam: clones existentes devem ser recriados ou
  resetados; qualquer push baseado no histórico antigo deve ser proibido após
  a troca (aviso no relatório). Mitigado: forks = 0, histórico curto, 2 PRs abertos.
- Push interrompido no meio: branches são independentes; um push parcial é
  refeito (operação idempotente sobre os mesmos tips determinísticos).
- Rollback: o backup mirror pré-push permite restaurar os refs antigos.

## Estado
`EXECUTED` em 2026-12-12, com autorização explícita do responsável em duas
etapas (caminho de reescrita; go para o push após revisão deste plano).
Push forçado das três branches executado a partir do clone ensaiado e
verificado no servidor: tips novos conforme a tabela acima, PRs #1/#2 abertos
com heads novos, refs `pull/*/merge` regeneradas somente com a história nova,
clone fresh sem os blobs. Clone local resetado para os novos tips (árvore
idêntica) e expurgado (`reflog expire` + `gc --prune=now`); clones temporários
destruídos.

Resíduo fora do alcance do push (SEC-HIST-01R, `OPEN`): os objetos antigos
seguem recuperáveis pela API do GitHub por hash conhecido até purge pelo
suporte. Ação do proprietário: abrir chamado em https://support.github.com
com repositório `mrjgodzilladev/sionixbot`, 2 PRs afetados, primeiro commit
alterado `88abb61337d36801634278aee981882acfb01cb0` e descrição genérica dos
dados (WAL/SHM SQLite históricos com identificadores Discord não rotacionáveis,
sem valores). Encerramento quando a API por hash retornar 404 para os dois SHAs.
