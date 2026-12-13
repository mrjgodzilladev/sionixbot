# Backup, restore e recuperação

## Conceitos (sem confusão)

- **Backup do SQLite** — cópia consistente do banco (`sionix.db`). É o que a CLI faz, inclusive com o bot rodando (API online do SQLite).
- **Backup completo da instalação** — banco **+** `.env` (segredo!) **+** `config.json` legado se houver **+** outbox **+** suas modificações de código. O backup do SQLite sozinho **não** inclui esses arquivos externos.
- **Snapshot** — fotografia da máquina/hospedagem num instante (ferramenta do provedor, se houver).
- **Restore** — voltar um backup para um **arquivo novo** e verificar antes de usar. Nunca por cima da única cópia.
- **Rollback** — voltar o conjunto inteiro (código + deps + config + banco compatível) a partir do backup pré-update.

## Backup (comandos reais)

```bash
mkdir -p -m 700 backups
npm run data -- backup data/sionix.db backups/sionix-<data-hora>.db
npm run data -- report data/sionix.db       # inventário p/ comparar depois
```

Se seus dados moram em outro `DATA_DIR`, use esse caminho nos dois comandos. Guarde a cópia **fora** da pasta/hospedagem do bot e o `.env` junto em local privado — banco sem token recupera a comunidade; token sem banco, não.

## Restore e verificação

```bash
npm run data -- restore backups/sionix-<data-hora>.db data/sionix.rollback.db
npm run data -- report data/sionix.rollback.db   # contagens conferem com o inventário?
npm run doctor                                   # ambiente/código contra este banco
```

Só então, com o bot **parado**, aponte `data/` (ou `DATA_DIR`) para o restaurado, preservando o banco atual degradado para diagnóstico. Se o bot estiver rodando, o restore é recusado (exclusividade) — esse bloqueio é proteção, não defeito.

## Recuperação por cenário

| Cenário | Caminho |
| --- | --- |
| Banco corrompido | Não force abertura. Restaure backup verificado (acima) |
| Volume perdido | Doctor/guarda acusam ausência; recupere o volume ou restaure backup no `DATA_DIR` correto — releia o log de “instalação nova” antes de seguir |
| Atualização interrompida | Transação desfaz a migração; repetir sobe de novo. Se a troca já ocorreu: rollback completo |
| Backup inválido | Volte ao **backup anterior verificado** (o mais novo nem sempre é o válido) e declare a perda do intervalo |
| Hospedagem encerrou | Nova instalação + restore do backup externo + `.env` de volta; reavalie o estado no Discord |
| Credencial perdida ou comprometida | Resete o token no Portal, atualize o `.env`, revise ações do bot no histórico |
| Instância duplicada | Encerre uma corretamente (Ctrl+C/SIGTERM), revise fila/outbox e efeitos externos duplicados |

Depois de **qualquer** restore/rollback: revise no Discord o que aconteceu depois do backup (bans aplicados, tickets resolvidos, cargos alterados) — o banco local não volta sozinho no Discord. E se um usuário pediu exclusão depois do backup, reaplique o planejamento antes de retomar (backups reintroduzem dados).

## Backup criptografado

Cifrar o arquivo de backup (age/GnuPG) com chave separada dos dados: procedimento completo em [backup-criptografado](../privacidade/backup-criptografado.md). Backup em claro só deve existir dentro do volume já protegido.
