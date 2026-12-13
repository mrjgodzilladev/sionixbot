# Backup e recuperação (BACKUP-RESTORE)

O banco do bot é **um arquivo** (`sionix.db`, dentro de `DATA_DIR` ou da pasta `data/` histórica). Backup é copiar esse arquivo com a ferramenta certa; recuperação é restaurar para um arquivo novo, conferir e só então trocar.

## Fazer backup

```bash
mkdir -p -m 700 backups
npm run data -- backup data/sionix.db backups/sionix-<data-hora>.db
npm run data -- report data/sionix.db
```

- Use o caminho real do seu `DATA_DIR` se você o configurou.
- Guarde a cópia **fora** da máquina/pasta do bot (outro disco ou nuvem privada) e guarde o `.env` junto, em local privado: banco sem token você recupera; token sem banco, você começa do zero.
- Para uma cópia criptografada do backup: [./privacidade/backup-criptografado.md](./privacidade/backup-criptografado.md).

## Restaurar e verificar

```bash
npm run data -- restore backups/sionix-<data-hora>.db data/sionix-restaurado.db
npm run data -- report data/sionix-restaurado.db
npm run doctor
```

Use um nome **novo** a cada restauração (o destino não pode existir — repetir o ritual com o mesmo nome falha de propósito). Quem confere o arquivo restaurado é o `restore` (integridade e identidade) mais o `report` acima; o `npm run doctor` valida a instalação/código contra o banco que os dados apontarem.

Só depois de conferir as contagens, com o bot **parado**, aponte os dados para o arquivo restaurado (preservando o banco atual para diagnóstico). Restore com o bot rodando é recusado — proteção, não defeito: duas instâncias sobre o mesmo banco corrompem o histórico.

## Ritual recomendado

- Backup antes de toda atualização ([UPDATING](./UPDATING.md)).
- Teste de restauração de tempos em tempos (restaurar — conferir — descartar a cópia de teste).
- O backup mais novo nem sempre é o válido: se um restore falhar na verificação, volte ao backup verificado anterior e declare a perda do intervalo.

Guia completo por cenário (banco corrompido, volume perdido, hospedagem encerrada, credencial comprometida): [./manutencao/backup-e-recuperacao.md](./manutencao/backup-e-recuperacao.md) · exclusividade/lock: [./manutencao/exclusividade-lock.md](./manutencao/exclusividade-lock.md) · criptografia de infraestrutura: [./seguranca/criptografia-infraestrutura.md](./seguranca/criptografia-infraestrutura.md).
