# DATA_SUBJECT_ERASURE_REPORT — GOV-SIONIX-014 (Etapas K/L/M/N)

> **Estado honesto:** planejador em produção (dry-run) + motor de aplicação
> **experimental confinado a testes sintéticos**. Aplicação em dados reais:
> **BLOQUEADA** por desenho nesta versão (SB-PRIVACY-001). Nenhum dado real
> foi excluído. G-16 permanece aberto por definição.

## Inventário (por guild — um escopo por vez)

| Categoria | Ação no plano | Fundamento |
| --- | --- | --- |
| `warns` (alvo) | delete | registro próprio sobre o titular |
| `warns` (moderador) | anonymize | preserva o aviso de terceiros |
| `stats_mod` (alvo/moderador) | anonymize | histórico agregado sem o identificador *do titular* (motivo/timestamps permanecem; reidentificação por contexto em guild pequena é possível — limite declarado) |
| `tickets` (dono) | delete (linha local) | canal/conteúdo vivem no Discord (external) |
| `tickets` (closed_by) | anonymize | preserva registro de atendimento |
| `tempbans` (usuário) | retain-review | segurança operacional/revisão |
| `afk` | delete | estado efêmero próprio |
| `suggestions` (autor) + votos nela | delete | conteúdo/votos ligados |
| `suggestion_votes`/`poll_votes`/`giveaway_entries` (próprios) | delete | participações próprias |
| `polls`/`giveaways` (hospedagem) | **retain-review** | registros compartilhados (votos/entradas de outros) |
| `jobs` pendentes do usuário | retain-review (impedimento) | não concluir operação alheia por exclusão |
| `jobs` terminais | retain-review | histórico operacional |
| Outbox | manual (contagem) | reconciliação é processo próprio; não tocar |
| Discord (mensagens/canais/bans) | external | fora do alcance local — declarado no plano |

Payloads de jobs (`$.userId`) e referências de moderador estão no inventário —
`user_id` sozinho não descreve todos os vínculos.

## Separação estrutural (Bloqueio de produção)

- `src/core/privacy-plan.js` + `src/privacy-plan.js`: **só planeja**;
  qualquer `apply/--apply/--force/--execute` → `SB-PRIVACY-001`.
- `scripts/privacy-erasure-apply.js`: motor destrutivo **fora de `src/`**,
  não importado por nenhum entrypoint, **excluído do pacote de produção**
  pela allowlist (verificado no tar). Defesa extra no motor: recusa o
  caminho do banco padrão da instalação principal do repo.
- Não é proteção contra quem modifica o código-fonte deliberadamente — é
  bloqueio de ativação acidental/indevida pela interface distribuída.

## Plano vinculado ao estado

Fingerprint SHA-256 sobre escopo + `user_version`/`application_id` + contagens
por categoria. O motor recalcula **dentro** de `BEGIN IMMEDIATE` sob o lock
operacional: divergência → rollback + `PLAN_STALE` (replanejar); deleções já
zeradas por aplicação anterior → `alreadyApplied` idempotente. Falha injetada
no meio → rollback total provado em teste.

## Transações e limites (sem promessas falsas)

- SQLite: transacional (delete/anonymize de linhas relacionadas numa tx).
- Outbox JSONL, backups e Discord: **fora** da transação — não há atomicidade
  distribuída e o plano diz isso.
- Sem `VACUUM`/`secure_delete` nesta etapa: remover linhas não garante
  apagamento físico irrecuperável (páginas livres podem reter bytes até
  reuso/reescrita pelo SQLite).
- **Backups reintroduzem**: restaurar cópia anterior desfaz a exclusão local
  (provado em teste). Estratégia recomendada ao operador: após qualquer
  restore, reexecutar planejar→(futura aplicação autorizada) para exclusões
  já determinadas; **sem** criar banco de “tombstones” com identificadores
  (reintroduziria dado pessoal só para provar remoção — trade-off registrado).
- Registros de terceiros nunca são apagados por tabela inteira: hospedagem de
  sorteio/enquete e histórico alheio permanecem (anonimização limitada ao
  campo do titular, quando aplicável pelo desenho experimental).

## Evidências (fixtures sintéticas, 2 guilds)

`test/privacy-erasure.test.js` (8 cenários): inventário escopado + hash
inalterado no dry-run; aplicação preserva outra guild (mesmo usuário),
terceiros na guild e registros compartilhados; plano adulterado/stale
recusado; falha no meio com rollback integral; lock ocupado recusa;
usuário inexistente = plano vazio no-op; restore de backup reintroduz
(limitação demonstrada); CLI sem caminho de aplicação (SB-PRIVACY-001).
Zero execuções contra dados reais.


---

## Adendo GOV-SIONIX-016 (RES-014C-01)

O motor de ensaio passou a exigir **registro do harness** (realpath +
SHA-256 no nascimento da fixture): pertencimento fora do registro, arquivo
trocado após a criação ou schema pré-v2 recusam antes de qualquer escrita;
reaplicação idempotente legítima é reconhecida pela revalidação
transacional. A limitação estrutural permanece declarada: quem tem o
repositório de desenvolvimento pode importar o módulo — o confinamento
protege a interface distribuída, não é fronteira contra o detentor do código.

---

## Adendo GOV-SIONIX-017A

O executor administrativo produtivo foi implementado
(`src/core/privacy-executor.js`, CLI `privacy:executor`) com plano v2
vinculado ao **conteúdo** (não só contagens), confirmação integral, lock,
transação com rollback provado, bloqueio por impedimentos/outbox e recibo
minimizado — validado exclusivamente sobre fixtures sintéticas (PE-01…35,
`PRIVACY_EXECUTOR_QA_REPORT.md`). O motor experimental de `scripts/`
permanece confinado e fora do pacote. **G-16: parcialmente atendido**
(implementado+validado localmente); encerramento exige versão consolidada/
distribuída e decisão do mantenedor. Nenhuma exclusão real foi executada;
`secure_delete` é ligado apenas na conexão de aplicação, sem promessa de
apagamento físico.
