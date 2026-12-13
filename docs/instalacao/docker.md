# Docker

> Receita **validada localmente** (build + persistência entre recriações de container, ensaios com Podman nos GOV-013/014C/015; Docker usa os mesmos comandos). A versão descrita é a **candidata 3.0.0** (sem release pública ainda). Docker é uma opção — o bot também roda sem ele. Os exemplos usam `docker`; com Podman, troque `docker` por `podman`.

## Ideias rápidas

- **Imagem**: pacote pronto do programa (código compilado + dependências de produção). Quem builda fica com o TypeScript; a imagem final roda só o necessário.
- **Container**: a imagem em execução.
- **Volume**: disco persistente separado da imagem. Sem volume, recriar o container **apaga os dados** (a imagem volta ao estado do build). Com volume em `DATA_DIR`, os dados sobrevivem a rebuilds e recriações.
- O nome de volume usado em **todas** as páginas desta documentação é **`sionix-dados`** — usar outro nome cria um volume novo vazio e faz os dados “sumirem” para o outro volume.

## Primeira subida

```bash
docker build -t sionixbot -f docker/Dockerfile .   # com Podman: troque docker por podman

# 1) arquivo de ambiente FORA do repositório, permissão restrita:
#    /caminho/privado/sionix.env contendo DISCORD_TOKEN=..., DISCORD_APPLICATION_ID=..., GUILD_ID=...

docker run -d --name sionixbot \
  --env-file /caminho/privado/sionix.env \
  -v sionix-dados:/data \
  sionixbot
docker logs -f sionixbot
```

- A imagem já define `DATA_DIR=/data`, usuário sem privilégios (`node`) e comando `node dist/index.js`.
- **Nunca** coloque token no Dockerfile nem na imagem: use `--env-file` (arquivo fora do repositório, `chmod 600`) ou o painel da hospedagem. `-e DISCORD_TOKEN=...` na linha de comando vaza para histórico/lista de processos — evite como receita principal.
- Não use `--privileged`: não é necessário para nada no bot.

## Operação diária

```bash
docker logs -f sionixbot        # acompanhar saída
docker stop sionixbot           # encerrar com calma (o bot drena e fecha)
docker start sionixbot          # religar o MESMO container (dados do volume, intactos)
docker rm sionixbot             # remover o container (os dados ficam no volume)
```

## Atualizar a imagem (com os dados preservados)

```bash
# 1) backup verificado (seção abaixo) e confira o restore
docker stop sionixbot
docker build -t sionixbot -f docker/Dockerfile .      # nova imagem (com Podman: troque docker por podman)
docker rm sionixbot                                    # remove o container antigo
docker run --rm --env-file /caminho/privado/sionix.env -v sionix-dados:/data sionixbot node dist/doctor.js   # conferir ANTES de subir (bot parado)
docker run -d --name sionixbot --env-file /caminho/privado/sionix.env -v sionix-dados:/data sionixbot
docker logs -f sionixbot                               # conferir a subida
```

## Backup consistente (recomendado)

Com o bot **parado** é o caminho simples e completo; online, o backup do SQLite também é consistente, mas não inclui `.env`/outbox:

```bash
mkdir -p backups
docker stop sionixbot
docker run --rm -v sionix-dados:/data -v "$PWD/backups":/bk sionixbot \
  sh -c 'node dist/data-cli.js backup /data/sionix.db /bk/sionix-$(date +%Y%m%d-%H%M%S).db && cp /data/audit-outbox.jsonl /bk/outbox-$(date +%Y%m%d-%H%M%S).jsonl 2>/dev/null || true'
# guarde também uma cópia privada do arquivo de ambiente (.env/--env-file) — ele é segredo
```

**Restore:** pare o bot, copie o backup para o volume com um container efêmero e **ajuste a posse** para o usuário do bot (`docker run --rm -v sionix-dados:/data -v "$PWD/backups":/bk alpine sh -c 'cp /bk/<arquivo>.db /data/sionix.db && chown 1000:1000 /data/sionix.db'` — somente com o bot parado), rode o Doctor e suba. Restaurar não desfaz ações já feitas no Discord.

## Registrar comandos (uma vez, com o bot parado)

```bash
docker run --rm --env-file /caminho/privado/sionix.env -v sionix-dados:/data sionixbot \
  node dist/register.js --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO
```

O registro abre o banco (exige exclusividade livre): rode com o bot **parado**, antes da primeira subida definitiva.

## Estados verificados

| Ambiente | Estado |
| --- | --- |
| Build Podman + persistência entre recriações | Validado (GOV-013/014C/015) |
| Doctor/lock entre dois containers no mesmo volume | Validado (segundo bloqueado) |
| Docker em hospedagem específica | Ver [Hospedagem](../hospedagem.md) |
