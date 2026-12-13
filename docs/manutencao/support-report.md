# Support Report: pedir ajuda sem vazar segredos

```bash
npm run support:report                 # imprime na tela
npm run support:report -- --out relatorio.json   # grava (arquivo novo, 0600)
```

## O que ele coleta (lista fechada)

Versão, runtime/compatibilidade, sistema em nível grosso (SO + arquitetura), resumo do Doctor (status por check), módulos ligados/desligados (prefixo, boas-vindas, Studio), existência/tamanho do banco, estado da exclusividade, existência de backup (contagem e faixa de idade — sem nomes de arquivo) e a presença do token (**só sim/não**).

## O que ele nunca coleta

Valores de `.env`, token, client secrets, cookies, bancos/WAL/SHM, outbox, conteúdo de tickets/mensagens, motivos de moderação, nomes de usuários, e-mails, IDs de guild/canal/membro, hostname, nome de usuário do sistema, caminhos completos da sua máquina e logs brutos.

O desenho é por **lista positiva**: só entra o que está enumerado acima. Há ainda uma camada de redação sobre as saídas como defesa adicional — mas a garantia principal é não coletar. Mesmo assim, **revise o relatório antes de compartilhar**: nenhum relatório futuro é prometido absolutamente livre de informações sensíveis em qualquer contexto.

## Regras de uso

- Nada é enviado automaticamente: o comando só imprime ou grava o arquivo que você pediu.
- `--out` recusa sobrescrever arquivo existente e recusa destino via symlink; o arquivo nasce `0600`.
- Nunca anexe junto: `.env`, `sionix.db`, `-wal`/`-shm`, outbox, backups ou prints com token. Para o pedido de ajuda bastam o Support Report revisado + a descrição do problema.

## Limitações

- Com a instalação ativa, a integridade do banco aparece como não verificada (o Doctor não força leitura insegura).
- O relatório não substitui o procedimento de backup: ele é diagnóstico, não cópia de dados.
