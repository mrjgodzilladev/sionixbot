# Erros operacionais — catálogo (GOV-014)

> Códigos estáveis para o operador reconhecer o problema sem o mantenedor.
> Prefixos `SB-` aqui são **códigos de erro de produto** — distintos dos IDs
> `SB-01…` de achados de auditoria legada citados em docs históricos.
> Cada entrada: o que aconteceu · onde · se algo foi alterado · o que fazer.

## SB-RUNTIME-001 — Node.js fora da faixa suportada
Recusa dos entrypoints (bot, register, data-cli, demo) **antes** de abrir
banco ou conectar. Nada foi iniciado. Instale 22.18+, 24.x ou 26.13.1+.

## SB-LOCK-001 — Outra instância usando estes dados
Exclusividade operacional detida (ver `DATA_DIRECTORY_REPORT.md`). O bot ou a
operação de manutenção recusou iniciar; **nenhum dado operacional foi
alterado por essa tentativa**. Encerre a outra instância corretamente
(Ctrl+C/SIGTERM) e rode `npm run doctor`. Nunca apague arquivos de lock na mão.

## SB-CONFIG-001 — Token não configurado
`DISCORD_TOKEN` ausente ou igual ao placeholder do exemplo, no boot.
Nada foi iniciado/conectado. Preencha o `.env` (segredo: nunca compartilhe).

## SB-CONFIG-002 — DATA_DIR vazio ou inválido
`DATA_DIR` definido mas vazio/em branco, ou caminho inacessível. Nada criado
silenciosamente no lugar errado. Corrija o valor no `.env`.

## SB-CONFIG-003 — DATA_DIR sem banco, com banco no padrão
Guarda anti-banco-vazio: volume não montado ou caminho errado. Nada foi
criado/movido. Revise `DATA_DIR`/volume; instalação nova intencional usa
`SIONIX_ALLOW_EMPTY_DATA_DIR=1` uma única vez.

## SB-DB-001 — Banco não pôde ser aberto
Arquivo corrompido/ilegível ou acima de 256 MiB (mensagem cita o caminho e a
causa técnica). O bot não inicia sobre banco suspeito. Restaure um backup
verificado para arquivo novo (`npm run data -- restore`) — nunca force.

## SB-DB-002 — Schema mais novo que o código
`user_version` maior que o suportado. Nada foi migrado. Atualize o código ou
restaure um backup compatível com o código atual.

## SB-BACKUP-001 — Backup/restore recusado
Destino já existe, fonte/identidade inválida, disco cheio ou sem permissão
(o parcial é removido; a fonte nunca é tocada). Libere espaço/permitexo,
use destino novo. Ver `BACKUP_AND_DISASTER_RECOVERY.md`.

## SB-UPDATE-001 — Atualização interrompida
Volte pelo procedimento de rollback do `MIGRATION_GUIDE.md` (conjunto
completo via backup pré-update verificado). Restaurar banco não desfaz
ações já feitas no Discord — revise lá depois.

## SB-AUTH-001 — Registro de comandos recusado
IDs divergentes do `.env`, token de outra aplicação ou runtime incompatível
(cada caso com mensagem própria no ato). Nada é registrado remotamente
nessas recusas. Confira token/aplicação/servidor e tente de novo.

## SB-DOCTOR — Diagnóstico inconclusivo (saídas 1/2)
Exit 1 = erro encontrado · Exit 2 = algum check BLOQUEADO (banco ativo ou
índice não verificável). Avisos não impedem o boot. O Doctor nunca altera
arquivos — rode-o pelo `npm run doctor` e siga o "Próximo passo" de cada item.

## SB-SUPPORT-001 — Support Report recusou gravar
Destino já existe, é symlink, ou escrita falhou (nada parcial é promovido).
Escolha outro nome/arquivo; revise o relatório antes de compartilhá-lo.

## SB-PRIVACY-001 — Exclusão individual: somente planejamento
O comando de privacidade desta versão **só planeja** (dry-run). A aplicação
destrutiva está bloqueada em produção por desenho (ver
`DATA_SUBJECT_ERASURE_REPORT.md`). Nenhum dado é apagado por esta ferramenta
neste estado.

## SB-LOCK-004 — Outbox pertence a outra instalação
O marcador de pertencimento da outbox diverge da identidade desta
instalação (reuso sequencial entre instalações independentes). Nada foi
iniciado nem alterado. Aponte `AUDIT_OUTBOX_PATH` para um arquivo próprio
(padrão: dentro do `DATA_DIR`) e reconcilie registros antigos manualmente
em janela de manutenção. Nunca sobrescreva/apague o marcador na mão.

## SB-PRIVACY-003 — Plano de exclusão inválido ou adulterado
Estrutura/categorias/campos desconhecidos ou contagens divergentes do
estado conferido. Nada foi alterado. Replaneje a partir do banco correto.

## SB-PRIVACY-004 — Confirmação do plano ausente ou divergente
A aplicação exige `--confirm` com o hash integral do `stateHash` do plano.
Sem `--force` nesta ferramenta. Revise o plano e confirme deliberadamente.

## SB-PRIVACY-006 — Plano desatualizado (estado mudou)
O estado relevante (inclusive conteúdo com contagens iguais) divergiu do
planejado, ou o plano pertence a outra instalação. Nada foi alterado.
Replaneje e tente de novo.

## SB-RET-001 — Retention Planner é somente leitura
Qualquer tentativa de aplicar/purgar por esta ferramenta (flag ou
variável) é recusada. Nada foi alterado. A retenção automática permanece
desabilitada; manutenção efetiva exige processo próprio autorizado.
