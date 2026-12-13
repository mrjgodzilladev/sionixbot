# BACKUP_AND_DISASTER_RECOVERY — GOV-SIONIX-012 (Etapa K)

## 1. O que está comprovado (não prometido além disso)

| Capacidade | Estado | Evidência |
| --- | --- | --- |
| Backup consistente com WAL, processo rodando (API online do SQLite) | ✅ | `copyDatabase` + suíte “backup includes WAL changes” |
| Backup valida integridade + identidade (era/app-id) dos dois lados | ✅ | `sqlite-backup.js`; suíte rejeita estrangeiro/truncado/outra app |
| Destino novo obrigatório (`wx`, 0600), parcial removido em falha | ✅ | E-08 (disco cheio: recusa + limpa) |
| Restore só p/ arquivo novo + validação antes de escrever | ✅ | `restoreDatabase`; suíte symlink/truncado |
| Backup do legado 2.1.0 sem runtime legado | ✅ | E-02 (CLI nova sobre cópia parada) |
| Rollback = restaurar backup pré-update | ✅ | E-02 passo 4 (v0 intacto) |
| Agendamento/rotação automáticos | ❌ Não implementado | Manual hoje (diretriz F1-RET-02) |
| Backup do `.env`/config junto | ⚠️ Manual | Incluir `.env` (segredo!) e inventário `data report` ao lado |
| Cópia fora da hospedagem | ⚠️ Procedimento | Nenhum mecanismo interno; guia Fase 3 |

## 2. Perfis proporcionais (intenção × prova)

| Perfil | Rotina proposta | RPO pretendido | RPO comprovado | RTO pretendido | RTO comprovado |
| --- | --- | --- | --- | --- | --- |
| Casual (1 servidor, 1 admin) | Backup manual antes de update + mensal, 1 cópia fora do host | ≤30 dias | Só o último backup manual (E-02) | <1h manual | Restore validado viável em minutos (não cronometrado em host real) |
| Comunidade ativa | Semanal + pré-update, 2 cópias fora | ≤7 dias | Idem (depende do operador) | <1h | Idem |
| Operação crítica | Diário + pré-update, off-host, ensaio de restore mensal | ≤24h | Não comprovado (sem automação) | <1h | Não comprovado em host real |

**Nunca prometer além da coluna “comprovado”.** Automação de backup (agendador
do host/cron externo) é preferência de desenho à feature interna: zero código
novo no bot, funciona em qualquer hospedagem com shell.

## 3. Cenários de desastre (resposta esperada)

| Cenário | Resposta | Armadilha |
| --- | --- | --- |
| Hospedagem encerrou | Restaurar último backup off-host em instalação nova; re-registrar comandos se preciso | Backup só na hospedagem morta = perda total |
| Banco ilegível | Bot recusa (E-06, honesto); restaurar backup verificado em arquivo novo; nunca forçar abertura | “Consertar” copiando WAL solto de outro estado |
| Update falhou | Rollback via backup pré-update verificado (E-02) | Trocar só o código (E-10b diverge) |
| Token vazou | Revogar/rotacionar no Portal **antes** de confiar no restore; conferir ações do bot no Discord | Restaurar DB não desfaz ações já feitas no Discord |
| Operador perdeu acesso | Segundo responsável precisa: `.env` novo token, backups, este runbook | Segredo só na cabeça de 1 pessoa |
| Último backup inválido | Voltar ao anterior verificado; declarar a perda do intervalo | Promover backup por ser “o mais novo” (proibido por desenho) |
| Backup antigo demais | Aceitar RPO real; reexecutar exclusões posteriores (privacidade) | Achar que restore é “viagem no tempo” completa |

## 4. O efeito colateral que ninguém pode esquecer

Restaurar o passado local sobre um presente do Discord: jobs vencidos disparam,
tickets já fechados à mão no Discord podem reaparecer como abertos no banco
(reconciliação só cobre parte), bans feitos depois do backup não estão no
banco. O runbook pós-restore (Fase 3) manda: conferir fila/tickets/bans no
Discord nas primeiras horas e não registrar comandos de novo sem necessidade.

## 5. Veredito

A mecânica de backup/restore é **forte e provada**; a disciplina (agendar,
copiar para fora, ensaiar restore, guardar `.env` junto) é humana e hoje não
é assistida por ferramenta. Prioridade P1: perfis documentados + Doctor
checando idade do último backup. Automação interna: P3 (só com demanda).


---

## Adendo GOV-SIONIX-013

Backup em `DATA_DIR` alternativo coberto pelos testes de integração e pelo
ensaio Docker (persistência através de recriação de container com volume);
disco cheio refeito com tmpfs limitado (recusa + parcial removido, fonte
íntegra). Rollback continua = conjunto completo via backup verificado
(ver `SAFE_UPDATE_REPORT.md`).


---

## Adendo GOV-SIONIX-014

`restore` agora exige exclusividade no diretório de destino (recusa
SB-LOCK-001 sob instância ativa); backup online segue sem lock por desenho.
Exclusão individual **não** remove dados de backups: restaurar cópia
anterior reintroduz registros (demonstrado em teste) — procedimento de
replanejamento pós-restore em `DATA_SUBJECT_ERASURE_REPORT.md`.

---

## Adendo GOV-SIONIX-017A — backup criptografado

O backup operacional (`npm run data -- backup`, destino `wx` 0600) deve ser
cifrado com ferramenta consolidada (`age` preferencialmente; GnuPG
simétrico equivalente) com chave separada dos dados, verificado por
restauração de teste em arquivo novo. Ensaio sintético GnuPG aprovado
(round-trip, chave errada/adulteração/truncamento recusados); `age` segue
NOT_RUN no host de ensaio até instalação da ferramenta. Procedimento
completo: `docs/privacidade/backup-criptografado.md`.
