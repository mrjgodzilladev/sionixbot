# Resposta a incidentes — guia operacional (GOV-014)

> Procedimentos proporcionais por público. Nenhum prazo único serve para
> todos: obrigações de comunicação variam por jurisdição e papel (veja a
> tabela final). Em todos os casos: preserve evidências, não delete dados na
> pressa e não prometa conclusões antes de verificar.

## 1 · Token exposto
1. Identifique onde vazou (log público, commit, mensagem). **Não** cole o token em issues.
2. No Discord Developer Portal, **resete o token do bot** imediatamente (o antigo morre).
3. Ponha o novo **só** no `.env` privado da instalação (nunca em issue/PR/chat).
4. Revise ações recentes do bot no Discord (bans/mensagens/cargos estranhos) e no histórico local (`/historico`).
5. Se a exposição foi pública e recente, considere que qualquer pessoa pôde agir como o bot nesse intervalo; restaure o estado legítimo manualmente no Discord se necessário.
6. **Restaurar backup não desfaz ações no Discord** — revise-as explicitamente.

## 2 · Banco exposto (arquivo `.db`/WAL/backup compartilhado)
1. Contenha: remova/revogue o acesso à cópia exposta; troque credenciais da hospedagem se aplicável.
2. Preserve uma cópia segura para investigação (não publique).
3. Categorias prováveis: IDs, motivos de moderação, avisos, tickets (metadados), payloads de jobs — **não** há senhas de usuários no banco.
4. Avalie impacto e comunicações aplicáveis (tabela abaixo). Rotacione o token do bot se o `.env` estava junto.

## 3 · Backup exposto
Trate como banco exposto (é a mesma informação). Backups devem ficar fora da hospedagem principal, com permissão restrita (0600) e, onde exigido pelo seu contexto, criptografados por ferramenta do operador (ver `DATA_STORAGE_SECURITY_REPORT.md`).

## 4 · Instâncias duplicadas (SB-LOCK-001)
1. Localize os dois processos/operadores (painel da hospedagem, `ps`, outros containers).
2. Encerre **um** deles corretamente (Ctrl+C/SIGTERM — nunca SIGKILL como rotina).
3. Revise efeitos do período duplicado: jobs executados 2× são mitigados pelo lease; respostas/comandos duplicados são responsabilidade de revisão manual no Discord; confira a fila e o outbox no Studio/`npm run data -- report`.
4. Se os dois usavam tokens/bancos diferentes, o lock não os impede — corrija a configuração da hospedagem.

## 5 · Banco corrompido (SB-DB-001)
1. Não force abertura nem copie WAL solto de outro estado.
2. Preserve o arquivo suspeito para diagnóstico.
3. Restaure backup **verificado** para arquivo novo (`npm run data -- restore …`) e confira `report` + `quick_check` (Doctor).
4. Aponte `data/`/`DATA_DIR` ao restaurado (preservando o degradado), suba, revise efeitos externos posteriores ao backup.

## 6 · Volume perdido / DATA_DIR errado (SB-CONFIG-003)
1. Não aceite “instalação nova” como diagnóstico sem verificar: o bot pode recusar (guarda) ou o Doctor acusar banco não localizado.
2. Localize backups (inclusive fora da hospedagem) e o `DATA_DIR` correto; monte o volume certo antes de subir.
3. Se nada existir em lugar nenhum, a perda é indistinguível de instalação nova — restaure do backup externo e reconfigure (`/setup`) revisando o estado no Discord.

## 7 · Atualização interrompida
Siga o rollback do `MIGRATION_GUIDE.md` (conjunto completo via backup pré-update verificado). Não troque só o código sobre banco migrado.

## 8 · Dependência vulnerável
1. Identifique pacote/versão no lockfile e se o código exposto executa esse caminho.
2. Mitigue atualizando **com a suíte verde** (`npm audit` limpo não é condição suficiente sozinho em advisory novo: confira o advisory).
3. Comunique conforme `SECURITY.md` (relato privado quando disponível; nunca com segredos).

## Comunicações (matriz resumida — não é parecer jurídico)
| Situação | Discord | Titulares/ANPD (LGPD) | Notas |
| --- | --- | --- | --- |
| Acesso não autorizado a API Data/incidente de segurança | **Notificar prontamente** (§5c) e cooperar | ANPD em 3 dias úteis (Res. CD/ANPD 15/2024) havendo risco/relevante impacto; titulares quando cabível | Prazos/controles variam por papel e jurisdição |
| Operação encerrada | Apagar API Data (§5b/§9b) | Eliminação pós-término conforme finalidade | Inclui backups sob seu controle |
| Pedido de exclusão do titular | — | Atender no escopo da sua comunidade (procedimento em `DATA_SUBJECT_ERASURE_REPORT.md`) | O mantenedor do software não acessa suas instalações |

Na dúvida entre vários prazos/regimes, prevalece a orientação jurídica local da sua organização — este guia não substitui essa análise.
