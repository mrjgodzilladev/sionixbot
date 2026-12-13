# SAFE_UPDATE_REPORT — GOV-SIONIX-013 (Etapas H/I/J)

Procedimento canônico: **`MIGRATION_GUIDE.md`** (22 passos consolidados;
`docs/migracao.md` virou ponteiro). Nada de script destrutivo/automático:
o operador executa e confirma cada etapa. Abaixo, o que foi ensaiado.

## 2.1.0 (resposta direta)

A legada **não tem** `npm run data` (confirmado na árvore `main`). O
procedimento usa a CLI **nova** sobre o banco legado **parado** (backup pela
API online) — nunca depende do runtime antigo para o backup, e nunca migra
sobre o único banco real antes de backup verificado + ensaio em cópia.

## Ensaio ponta a ponta com o pacote de produção (executado)

Fixture 2.1.0 sintética completa → backup pela CLI do pacote → migração da
**cópia** pelo `createStore` do pacote → comparação → reabertura → restore
do backup pré-migração:

- Contagens por tabela **iguais** antes/depois; schema v7.
- Tickets: duplicado aberto reconciliado (mais antigo aberto, motivo registrado).
- Jobs legados: `legacy-reminder:{1,2}`, `legacy-giveaway:{1,3}` (vencidos
  também — disparam na subida; avisado no guia).
- Tempbans legados: **zero jobs** (revisão manual, preservados na tabela).
- Órfão proposital detectado pelo relatório de integridade.
- Reabertura idempotente (sem duplicar jobs); rollback = restore v0 íntegro.

## Inventário de preservação (resultado, não promessa)

Preservados: warns, histórico, tickets (política de reconciliação acima),
sorteios/enquetes/sugestões e participações, configurações por guild
(liquidadas via import opcional do `config.json` quando compatível).
Transformados: lembretes/sorteios ativos → jobs. Requerem revisão:
painéis de cargos (suspensos → recriar), canais duplicados (limpeza manual),
tempbans legados (manual). `config.json` malformado → recusa clara
(`config.json contém JSON inválido`, ensaiado). Arquivos personalizados:
inventário manual (`git status`/lista) no passo 1 do guia — o procedimento
nunca os sobrescreve silenciosamente (pasta nova + cópia seletiva).

## Falhas simuladas nesta etapa (Etapa J — subset executado)

| Falha injetada | Esperado | Observado |
| --- | --- | --- |
| Runtime incompatível (Node 25 + engine-strict) | Recusa | `EBADENGINE` ✅ |
| Tar truncado | Falha de leitura | `tar` exit 2 ✅ |
| Checksum adulterado | Divergência | `FALHOU` + aviso (1) ✅ |
| `.env` ausente/sem token | Recusa pré-rede | Mensagem clara, exit 1 ✅ |
| DB ausente (Doctor) | ERRO sem criar | ✅ (testes) |
| Volume/DATA_DIR errado + legado presente | Recusa de boot | guarda testada ✅ |
| WAL ativo no Doctor | BLOQUEADO sem abrir | exit 2 ✅ |
| DB corrompido | Recusa c/ causa | ✅ suíte + Doctor |
| Schema futuro (v99) | Recusa; report lê | ✅ E-02 |
| Disco cheio (tmpfs) | Recusa + sem parcial | ✅ |
| Config legada malformada | Recusa | ✅ |
| Downgrade por troca de código | Divergência conhecida | E-10b (GOV-012): jobs/settings invisíveis + legado re-dispara tabelas legadas → rollback só via backup |
| Migração interrompida | Rollback total | suíte (transação única) ✅ |

Não ensaiados aqui (documentados): download incompleto real (equivalente =
tar truncado), instalação interrompida no meio do `npm ci` em host real,
execução em diretório errado com cwd variado (resolução é `__dirname`-based;
Doctor/relativos ancorados na raiz cobrem o desenho).

## Rollback (resumo normativo)

Conjunto inteiro (código + deps + config + banco compatível + outbox),
**nunca** código antigo sobre banco migrado novo. Restaurar exige bot parado
e arquivo novo; depois, revisão manual dos efeitos no Discord (bans,
permissões, canais, tickets, sorteios feitos após o backup **não** voltam).
