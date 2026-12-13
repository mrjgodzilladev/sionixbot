# Privacidade: seus dados, onde ficam e como pedir exclusão

## O que o SionixBot guarda (e por quê)

Num único arquivo (`sionix.db`, na pasta de dados): configurações por servidor, avisos e histórico de moderação (quem fez, quem recebeu, motivo), tickets (metadados — **sem transcrição do conteúdo**, que fica só no Discord), lembretes agendados, sorteios/enquetes/sugestões e seus votos, cargos de painel, estados de lock e a fila de tarefas. O outbox de auditoria guarda, temporariamente, o que aguarda gravação no banco.

O que ele **não** coleta: conteúdo de mensagens em geral (só com permissão/intent de prefixo ligada), mensagens apagadas (snipe desligado), telemetria/analytics e nada é enviado ao mantenedor do projeto. Instalações são independentes: quem guarda os dados é **o operador da sua instalação** — o mantenedor do SionixBot não tem acesso a elas.

## Quem é quem

| Papel | Responsável por |
| --- | --- |
| Mantenedor do projeto | Código, correções e releases; **não** recebe seus dados |
| Operador da instalação | Hospedagem, `.env`/tokens, backups, updates e atendimento a pedidos de exclusão da sua comunidade |
| Administrador da guild | Configuração no Discord e equipe |
| Discord / hospedagem | Plataformas onde os dados também existem (fora do alcance local) |

## Privacy Planner: planejar não é excluir

```bash
npm run privacy:plan -- --db data/sionix.db --guild ID_DA_GUILD --user ID_DO_USUARIO
```

O planejador **identifica, conta e classifica** os registros daquela pessoa naquela guild: o que pode ser excluído, o que pode ser anonimizado (ex.: virar moderador de um aviso de outra pessoa), o que deve ser retido/revisado (jobs pendentes, hospedagem de sorteios/enquetes, tempbans) e o que está fora do alcance local (conteúdo no Discord, backups). Ele **não exclui, não anonimiza, não cancela jobs** — e nesta versão não existe aplicação produtiva: qualquer tentativa (`apply`, flags, variáveis) é recusada com `SB-PRIVACY-001` por desenho.

## Como um pedido de exclusão é atendido hoje (operador)

1. Confirme identidade e autoridade do solicitante por canal apropriado (a CLI não valida legitimidade jurídica — ID sozinho não é prova de titularidade).
2. Rode o planejador para a guild em questão; revise impedimentos com a pessoa (jobs pendentes e registros compartilhados são retidos/anônimizados por desenho).
3. A exclusão aplicada em produção **ainda não está disponível** nesta versão: o registro do pedido e a decisão devem ser tratados pelo procedimento da sua organização até a deliberação própria sobre o executor produtivo. Não improvise DELETE manual em massa no banco.
4. Lembre: backups anteriores **reintroduzem** os dados se restaurados — após qualquer restore, reexecute o planejamento antes de retomar.

## Limites honestos

- Exclusão local futura não alcança o que já está no Discord nem cópias de backup: o plano declara isso.
- Anonimização troca o identificador, mas motivos/textos permanecem no registro de terceiros — em comunidades pequenas, contexto pode reidentificar. Por isso anonimizar também é decisão revisada, não automática.
- Nada aqui declara conformidade automática com LGPD/GDPR: avalie com assessoria jurídica conforme o seu contexto.
