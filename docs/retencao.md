# Retenção, capacidade e backups — política aprovada (GOV-SIONIX-008)

> **Estado: APROVADA como diretriz de governança pelo mantenedor (GOV-SIONIX-008),
> com as ressalvas do Conselho V4.** Isso **não** autoriza implementação imediata
> nem ativa qualquer exclusão: retenção automática permanece desabilitada,
> nenhuma exclusão imediata, nenhum cron de expurgo e nenhuma rotação
> destrutiva automática (ver "Estado de F1-RET-02" ao final).

## Inventário de dados (SQLite)

| Tabela | Conteúdo | Crescimento | Limites atuais no código |
| --- | --- | --- | --- |
| `warns` | avisos por usuário/servidor (motivo em texto livre) | 1 linha/warn | leitura limitada a 10/consulta; **sem teto de armazenamento** |
| `stats_mod` | trilha de ações de moderação (incl. `op_id` de auditoria) | 1 linha/ação | **sem teto**; índice único parcial por `op_id` |
| `tickets` | tickets abertos/fechados (categoria, motivo de fechamento) | 1 linha/ticket | 1 aberto por usuário/servidor (índice único parcial); fechados sem teto |
| `giveaways` + `giveaway_entries` | sorteios e participantes | 1 linha/sorteio; 1/participante | entradas ≤ 5000/sorteio |
| `jobs` | fila persistente (lembretes, revisões de tempban, sorteios) | rotativa por execução | ≤ 5000 pendentes/running no total, ≤ 500/servidor; linhas concluídas permanecem |
| `suggestions` + `suggestion_votes` | sugestões e votos | 1/sugestão, 1/voto | sem teto |
| `polls` + `poll_votes` | enquetes e votos | 1/enquete, 1/voto | sem teto |
| `afk` | estado atual de AFK | ≤ 1/usuário/servidor | substitui por PK (autolimitado) |
| `reminders`, `tempbans` | tabelas legadas migradas para `jobs` | somente leitura histórica | migração única para `jobs` |
| `role_panels` | painéis de cargos registrados | 1/mensagem | sem teto |
| `guild_settings` | configurações por servidor (JSON ≤ 32 KiB) | 1/servidor | teto de 32 KiB/`CHECK` |

Transcrições estão **desabilitadas** (sem geração/leitura de transcrições de
tickets) até aprovação de política de privacidade específica — nada a reter hoje.

## Limites estruturais existentes

- Banco: teto rígido de **256 MiB** (`max_page_count` + recusa de abertura acima
  disso em `src/core/store.js`); WAL com `journal_size_limit` de 8 MiB.
- Fila `jobs`: tetos de enfileiramento (total e por servidor) acima.
- Participantes por sorteio: ≤ 5000.
- Configurações: ≤ 32 KiB por servidor.

## Diagnóstico de capacidade (implementado na Fase 1)

- `store.getCapacity()` / `capacityReport(db)`: bytes lógicos, nº de páginas e
  contagens por tabela (somente contagens; nunca valores).
- Studio → Observabilidade (operador/demo): linhas totais e top-5 tabelas.
- CLI offline: `npm run data -- report data/sionix.db` (JSON, somente leitura).

## Prazos aprovados como diretriz (GOV-SIONIX-008)

| Categoria | Retenção proposta | Justificativa | Impacto operacional |
| --- | --- | --- | --- |
| `jobs` em estado terminal, sem pendências | 90 dias | diagnóstico de falhas recentes basta; reduz ruído da fila | Studio perderia histórico antigo de execuções |
| `tickets` fechados | 12 meses | janela de revisão/disputas; metadados (sem transcrição) são leves | perde histórico consultável além do prazo |
| `stats_mod` | 24 meses com `op_id` preservado | trilha de auditoria para prestação de contas | relatórios de moderação retroativos limitados |
| `warns` | permanência na guild + 12 meses após a saída, **condicionado** a mecanismo confiável de identificação da saída (hoje inexistente) | escalonamento de punições depende do histórico do membro presente | enquanto o mecanismo não existir, fora de qualquer rotina de expurgo |
| `suggestions`/`polls` encerradas | 12 meses | valor histórico baixo após encerramento | perde acervo comunitário antigo |
| `giveaways` encerrados + entradas | 12 meses | comprovação de sorteios | perde comprovação antiga |
| `role_panels` órfãos (mensagem removida) | reconciliação **manual** | evita leitura de painéis mortos sem apagar às cegas | hoje apenas ocupam espaço |
| Transcrições | **permanecem desabilitadas** | sem política de privacidade aprovada para transcrições | nada a reter hoje |

### Exceções obrigatórias (nunca elegíveis à exclusão)

- Tickets **abertos**; operações **em andamento**; jobs aguardando
  **recuperação**; jobs aguardando **revisão administrativa**.
- Registros **pendentes no outbox** de auditoria.
- Registros necessários para **prevenir reprocessamento duplicado**
  (ex.: `op_id` da auditoria, seeds de sorteio em jobs pendentes).
- Registros cuja remoção comprometa a **integridade relacional**.
- Registros cuja situação **não possa ser determinada** com confiança
  (ex.: encerramento incerto, ex-membro sem marca de saída).
- Dados sob **preservação administrativa devidamente justificada e registrada**.

Quando não houver mecanismo confiável para determinar se um registro está
encerrado ou elegível, ele fica **fora** de qualquer futura rotina de expurgo
até que a condição possa ser estabelecida.

### Comportamento aprovado

- **Retenção automática desabilitada.** Nenhuma exclusão imediata, nenhum cron
  de expurgo, nenhuma rotação destrutiva automática.
- Diagnóstico de capacidade mantido como única operação automática (leitura).
- Qualquer implementação futura de limpeza exige, antes: dry-run, contagens
  por categoria, backup verificado, testes sintéticos, verificação de
  integridade pós-operação e **autorização específica do mantenedor**.

## Backups — rotação aprovada como diretriz

Base existente: `npm run data -- backup <origem> <destino>` (cópia consistente
via API de backup do SQLite, com verificação de integridade dos dois lados) e
`restore` para arquivo novo (nunca sobrescreve destino existente).

Recomendação operacional (fora do código, via agendador do sistema operacional
do mantenedor):

- Diário: manter os últimos **7** backups diários.
- Semanal: manter os últimos **4** backups semanais.
- Mensal: manter os últimos **3** backups mensais.
- Testar uma restauração por mês em arquivo temporário e conferir
  `quick_check` + contagens via `npm run data -- report`.
- Guardar backups **fora** da pasta `data/` do bot (ex.: volume separado),
  com acesso restrito ao operador. Backups contêm os mesmos dados pessoais do
  banco; aplicar a mesma retenção a eles.

### Relação retenção × cópias históricas

Excluir um registro do banco ativo **não** remove automaticamente cópias em
backups: cada backup é uma fotografia completa até sua própria rotação
(7 diárias / 4 semanais / 3 mensais). Portanto: (a) o prazo de retenção de um
registro só se completa quando a última cópia que o contém também expira pela
rotação; (b) após uma restauração, as regras de retenção devem ser
**reaplicadas** aos registros restaurados antes de qualquer nova operação;
(c) minimização e acesso restrito (permissões do operador, fora de `data/`)
são a mitigação enquanto as cópias existirem — nunca compartilhar backups
como artefato público.
- Crash-consistency: o comando de backup usa a API online do SQLite; ainda
  assim, prefira executá-lo em horário de baixo uso.

## Impacto de privacidade por categoria

| Categoria | Dado pessoal envolvido | Sensibilidade |
| --- | --- | --- |
| `warns` | IDs de usuário/moderador + motivo em texto livre | **Alta** — pode conter texto livre digitado em contexto disciplinar |
| `stats_mod` | IDs + ação + motivo (minimizado na auditoria: redact + ≤500 car.) | **Alta** — trilha disciplinar |
| `tickets` | dono, categoria, motivo de fechamento; **sem transcrição** (desabilitada) | Média — metadados de atendimento |
| `suggestions` | texto livre do autor (+autoria, salvo anônimo) | Média-alta — conteúdo de usuário |
| `polls` | pergunta/opções de texto livre | Média |
| `jobs` (payload) | lembretes (texto p/ DM), IDs de alvo em tempban/softban | Média |
| `giveaways` | prêmio (texto), participantes (IDs) | Baixa-média |
| `afk` | motivo livre curto do próprio usuário | Baixa-média |
| `guild_settings` | IDs de guild/canal/cargo + textos de configuração | Baixa (operacional) |
| `audit-outbox.jsonl` | espelho minimizado de `stats_mod` pendente | **Alta** — mesmo cuidado dos backups; nunca versionar |

Diretriz: quanto maior a sensibilidade, maior o cuidado no descarte —
`warns`/`stats_mod` exigem backup verificado + aprovação registrados antes de
qualquer expurgo; backups herdam a mesma retenção do banco vivo.

## Comportamento padrão (proposta)

- **Retenção desligada por padrão:** nada é excluído automaticamente, nunca.
  O comportamento atual (manter tudo até o teto estrutural de 256 MiB) continua
  valendo até aprovação explícita em contrário.
- Se aprovada no futuro, a configuração será **manual e por categoria**
  (comando explícito do operador, fora do agendador do bot), sem cron interno
  de expurgo nesta etapa.

## Procedimento de exclusão (somente após aprovação — não implementado)

1. **Dry-run:** contagens por critério (idade) via diagnóstico relacional:
   `npm run data -- report data/sionix.db` + consultas `count(*)` por categoria
   e corte (ex.: `tickets WHERE status='fechado' AND closed_at < <corte>`).
   Nenhuma escrita nesta etapa.
2. **Backup verificado** imediatamente antes (`npm run data -- backup ...`) e
   restauração de teste do backup em arquivo temporário.
3. **Expurgo explícito** por categoria, em transação única por lote, com
   confirmação do operador e registro do quantitativo removido.
4. **Pós-verificação:** `data report` + `getIntegrityReport` comparados ao dry-run.
5. **Recuperação:** se algo sair errado, restaurar o backup do passo 2
   (`npm run data -- restore <backup> <arquivo-novo>`, bot parado) conforme
   `MIGRATION_GUIDE.md` §6.

## Estado de F1-RET-02 (registrado separadamente)

- **Aprovação da política:** concluída (GOV-SIONIX-008, com ressalvas V4).
- **Implementação de expurgo:** não autorizada.
- **Ativação de exclusão automática:** não autorizada.
- **Risco de crescimento do armazenamento:** permanece documentado e
  monitorado (diagnóstico de capacidade; teto estrutural de 256 MiB).

A política aprovada **não** significa retenção tecnicamente implementada:
enquanto nenhum expurgo for implementado/autorizado, os prazos acima são
diretriz de governança, não comportamento do sistema.

## Gaps conhecidos (sem correção automática nesta fase)

- `warns`, `stats_mod`, tickets fechados, sugestões e enquetes **crescem sem
  teto**: em servidores grandes, o teto estrutural de 256 MiB interrompe o bot
  em vez de degradar — o diagnóstico acima permite detectar a tendência antes.
- Não há marcação de "usuário saiu da guild" para expirar avisos de ex-membros.
- `data/audit-outbox.jsonl` (reconciliação de auditoria, Onda 3) deve ser
  incluído na rotina de backup/inspeção: linhas pendentes indicam auditoria
  ainda não reconciliada.

---

## Adendo GOV-SIONIX-017A — planejador implementado (somente leitura)

O diagnóstico por contagens evoluiu para o **Retention Planner**
(`npm run retention:plan`, detalhado em
[retencao-planejamento](./privacidade/retencao-planejamento.md)): classifica
elegibilidade potencial por categoria com os prazos acima, sem excluir
nada e sem opção de aplicação. **F1-RET-02 segue parcialmente atendido:**
diretriz + planejador existem; expurgo/ativos automáticos continuam não
implementados e não autorizados. Warns permanecem sempre em revisão (sem
evidência de saída); `stats_mod` com `op_id` idem.
