# Agendamentos

Lembretes, sorteios e revisões de tempban usam a fila persistente. O worker processa até 20 registros por rodada com uma chamada em voo. Em repouso, a espera cresce até quatro segundos. Rate limit interrompe a rodada e o registro entra em retry conforme sua resposta e o backoff.

Leases recuperam trabalho interrompido. Se o Discord aplicar um efeito e a resposta se perder, uma nova tentativa pode repetir esse efeito. Confirme o estado externo antes de intervenções administrativas.

O Studio permite consultar resultados e cancelar lembretes ainda pendentes. Reexecução e regras declarativas seguem no backlog. Um tempban marcado para revisão pode ser consultado na dashboard. Confira o ban e seu histórico antes de considerar o comando existente de desbanimento.
