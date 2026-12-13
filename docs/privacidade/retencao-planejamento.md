# Planejamento de retenção (somente leitura)

O Retention Planner aplica a política de retenção aprovada como **diretriz**
([política de retenção](../retencao.md)) apenas para **contar e classificar**
o que estaria potencialmente elegível — ele não exclui nada, não cria cron
e não tem modo de aplicação. Qualquer tentativa (`apply`, `--force`,
`--purge`, variável de ambiente) é recusada.

```bash
npm run retention:plan -- --db <caminho-do-banco> --out relatorio-retencao.json
```

(Opcional: `--now <data ISO-8601>` para simular uma data de referência.)

## Como ler o relatório

Para cada categoria: total, potencialmente elegível (prazo da diretriz
vencido e sem exceção conhecida), bloqueado, em revisão, dentro do prazo e
idade desconhecida — além de um retrato de capacidade (tamanho vs. limite
estrutural de 256 MiB). Nenhum ID ou conteúdo de titular aparece no relatório.

Prazos diretriz considerados: jobs terminais 90 dias; tickets fechados,
sugestões/enquetes/sorteios encerrados 12 meses (calendário); histórico de
moderação 24 meses (somente sem `op_id` de idempotência).

## Exceções que nunca viram “elegíveis” aqui

- Tickets abertos e jobs pendentes/em execução.
- Avisos (warns): não há evidência confiável de saída da guild nesta versão,
  então ficam sempre em revisão — nunca elegíveis por este planejador.
- Histórico com `op_id`: a dependência de idempotência vai para revisão.
- Linhas pendentes na outbox e painéis de cargos (órfãos exigem o Discord
  para confirmar): revisão manual.
- Datas ausentes/futuras: idade desconhecida, nunca elegível.

Sugestões e enquetes não têm marcador de encerramento no banco: a idade é
um **proxy declarado** na nota da categoria. Elegível potencial é ponto de
partida para revisão humana — não é ordem de exclusão. A retenção
automática permanece **desabilitada**; qualquer manutenção efetiva exige
processo próprio com backup verificado e autorização.
