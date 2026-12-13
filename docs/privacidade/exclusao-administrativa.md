# Exclusão individual assistida (Privacy Executor)

Jornada administrativa para atender a um pedido de exclusão de um titular em
**uma** comunidade (guild). A ferramenta é offline, executada pelo operador
no host — o bot, o Studio e o Discord **não** a acionam, e não existe
comando no Discord para isso.

## Antes de começar

- Confirme a identidade e a legitimidade do pedido pelo seu próprio processo
  (a ferramenta local não comprova identidade jurídica de solicitantes).
- Pare o bot se a janela de manutenção exigir (a exclusividade operacional
  recusa a aplicação com o runtime ativo — isso é proteção, não erro).
- Faça um backup verificado antes (`npm run data -- backup ...`) e proteja-o
  (ver [backup criptografado](./backup-criptografado.md)).

## Passo a passo

1. **Planejar** (somente leitura dos registros):

   ```bash
   npm run privacy:executor -- plan --db <caminho-do-banco> --guild <id-da-guild> --user <id-do-titular> --out plano.json
   ```

   O plano vincula escopo, schema, instalação, outbox e o **conteúdo**
   (hashes) das categorias afetadas. Ele mostra o que seria excluído,
   desvinculado (anonimizado de forma limitada), minimizado, retido para
   revisão, bloqueado ou externo ao alcance local.

2. **Revisar** o plano: categorias, impedimentos e limitações. Se houver
   impedimentos (jobs pendentes do titular, tempbans registrados, linhas
   da outbox dele), a aplicação será **recusada** — resolva a causa pela
   operação normal (deixe o job concluir, revise o tempban, reconcilie a
   outbox) e replaneje. Nunca cancele operações legítimas só para excluir.

3. **Aplicar** com confirmação deliberada (o hash integral impresso na
   geração do plano):

   ```bash
   npm run privacy:executor -- apply --db <caminho-do-banco> --guild <id-da-guild> --user <id-do-titular> \
     --plan plano.json --confirm <stateHash-do-plano> --receipt recibo.json
   ```

   Sem `--confirm` exato nada acontece; não existe `--force`. Se o estado
   mudou desde o plano (inclusive com as mesmas contagens), a aplicação é
   recusada como desatualizada — replaneje.

4. **Guardar o recibo** em local protegido: ele registra escopo, quantidades
   e status, sem conteúdo pessoal bruto. Se um backup antigo for restaurado
   depois, ele **reintroduz** os dados: replaneje e reaplique as exclusões
   já determinadas antes de retomar a operação.

## O que acontece com cada categoria

- **Excluído:** avisos recebidos, tickets abertos pelo titular (registro
  local), AFK, votos/participações dele em
  enquetes/sorteios, jobs terminais concluídos dele.
- **Conteúdo redigido e autoria desvinculada:** sugestões dele viram um
  registro compartilha­do sem autoria nem texto dele (os **votos de outras
  pessoas sobre ela são preservados**, com os contadores ajustados só pelo
  voto dele) — a mensagem no Discord continua externa e cabe ao operador
  removê-la lá.
- **Desvinculado (reidentificação limitada possível):** avisos/histórico em
  que ele foi moderador, histórico como alvo, tickets fechados por ele e
  sorteios hospedados por ele — o identificador vira um marcador genérico,
  mas textos e timestamps permanecem porque são também registro de
  terceiros. Em comunidades pequenas, contexto pode reidentificar pessoas:
  trate como revisão quando o risco importar.
- **Minimizado:** jobs falhos dele têm o payload **reconstruído** só com
  o marcador de desvinculação (tipo/status/attempts ficam nas colunas do
  job) — nenhum texto livre, ID de terceiro ou chave desconhecida
  sobrevive, inclusive em payloads de softban (`motivo`/`moderatorId`).
- **Bloqueia a aplicação:** jobs pendentes dele, tempbans registrados e
  linhas pendentes na outbox dele. A outbox **nunca** é apagada pela
  ferramenta.
- **Externo (fora da ferramenta):** mensagens, canais, bans e publicações
  no Discord — use as ferramentas do Discord conforme suas permissões.
  Excluir o registro local não apaga o conteúdo lá.

## Limites honestos

- Escopo é sempre **um usuário em uma guild**. O mesmo usuário em outras
  comunidades não é tocado. Não há exclusão global implícita.
- Exclusão lógica remove linhas; páginas livres, WAL, snapshots e backups
  podem reter bytes. Não prometemos apagamento físico irrecuperável.
- Não execute SQL manual como procedimento: use esta ferramenta e guarda
  os recibos. Não apague arquivos de lock para “destravar” nada.

## Após restaurar um backup (fluxo de reaplicação)

Restaurar um backup anterior **reintroduz** dados já excluídos depois dele.
A simples restauração do SQLite não desfaz ações externas (Discord) nem
apaga outros backups. Antes de voltar a operar:

1. Identifique qual backup será restaurado (data/hora) e em qual instalação
   ele será aplicado — o diretório de destino define a identidade; plano de
   outra instalação será recusado.
2. Pare o bot (exclusividade operacional) e restaure para um arquivo novo
   controlado (`npm run data -- restore`), nunca sobre o banco vivo.
3. Confira o que voltou: rode o planejamento para cada titular cuja
   exclusão tenha sido concluída após a data do backup. Use os **recibos**
   guardados (identificam escopo/operação sem conteúdo bruto) como lista de
   conferência — eles são registros administrativos: proteja-os (0600,
   local restrito) e mantenha-os apenas pelo prazo da sua política para
   cópias. Um recibo **não** autoriza nada sozinho: adulterá-lo não produz
   efeito algum no executor.
4. Se a outbox tiver pendências do titular, reconcilie-as pelo fluxo normal
   antes (a aplicação será bloqueada enquanto existirem).
5. Para cada exclusão a reaplicar: **replaneje** no banco restaurado,
   revise o novo plano, confirme com o novo hash e aplique. O plano antigo
   será recusado se o estado não for exatamente o planejado.
6. Verifique o resultado (contagens do escopo zeradas para as ações
   aplicáveis, integridade ok) e só então retome o serviço.

Janelas de interrupção honestas: a transação SQLite e a gravação do recibo
não são atômicas entre si. Se o processo cair depois do commit e antes do
recibo, o banco está no estado aplicado — na dúvida, **replaneje**: se nada
acionável permanecer, o resultado é `NO_OP` ("já aplicada"), nunca um novo
rollback. Se a gravação do recibo falhar após o commit, a CLI imprime o
recibo na saída e sai com erro de gravação, sem jamais anunciar rollback.
