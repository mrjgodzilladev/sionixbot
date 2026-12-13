# Hospedagem — onde rodar o SionixBot (GOV-013)

> Classificações honestas: **validado** = ensaiado localmente nesta etapa;
> **receita documentada** = segue a doc oficial do provedor, **não** executado
> na plataforma. Nada aqui promete suporte universal.

Requisitos comuns a todos: Node.js **22.18+ (linha 22), 24.x ou 26.13.1+**
(recomendado: 26) · disco/volume **persistente** para os dados · ~256 MB de
RAM livres (referência; instalação pequena sem Studio fica perto de 100 MB,
mas hospedagens com menos de 256 MB podem matar o processo) · saída de rede
para o Discord (gateway) · **uma** instância do bot por banco.

## Linux / VPS (validado por equivalência — mesmo SO da CI)

```bash
# pacote de produção (sem TypeScript):
mkdir sionixbot && tar xzf sionixbot-production.tar.gz -C sionixbot && cd sionixbot
npm ci --omit=dev --ignore-scripts
cp .env.example .env   # preencha DISCORD_TOKEN etc. (segredo: não compartilhe)
npm run doctor         # diagnóstico somente-leitura antes do primeiro start
npm run commands:register -- --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO   # uma vez, bot parado
npm start
```

- Use um usuário comum (sem root) dono da pasta; `data/` é ajustado para 0700.
- Para residir: systemd/PM2 da sua escolha apontando para `dist/index.js`,
  com `DATA_DIR` absoluto se os dados morarem fora da pasta do código.
- Backup agendável: cron do host chamando
  `npm run data -- backup data/sionix.db backups/<data>.db` com o bot parado
  ou não (a API do SQLite é consistente com o bot rodando, mas o restore
  sempre exige o bot parado). Veja `MIGRATION_GUIDE.md`.

## Docker (receita validada localmente com podman, 2026-12-12)

Receita em `docker/Dockerfile` (build separado de runtime, usuário `node`
não-root, `DATA_DIR=/data`, volume em `/data`):

```bash
docker build -t sionixbot -f docker/Dockerfile .     # com Podman: troque docker por podman
docker run -d --name sionixbot \
  --env-file /caminho/privado/sionix.env \
  -v sionix-dados:/data \
  sionixbot
```

Ensaio executado: banco criado no volume → container removido → container
novo com o mesmo volume → `doctor` exit 0 e dados presentes. Volume **novo
vazio** → `doctor` acusa banco não localizado (não finge sucesso).
Recriar a imagem **não** apaga o volume; apagar o volume apaga os dados —
backup continua sendo sua responsabilidade.

## SquareCloud (receita documentada — NÃO validada na plataforma)

Fatos da doc oficial (consulta dez/2026): runtime Node `recommended` já é a
linha 26; sem fase de build; `NODE_ENV=production`; disco do app persiste em
restart, mas **commit/upload sobrescreve arquivos de mesmo nome**.

1. Use o **pacote de produção** (já traz `dist/`): `squarecloud.app` com
   `MAIN=dist/index.js`, `MEMORY=256` (mínimo p/ bot), `VERSION=recommended`,
   `DISPLAY_NAME=SionixBot`. Sem `START` customizado (o default `node MAIN`
   basta; `npm start` exigiria build).
2. **Exclua os dados do upload**: `squarecloud.ignore` listando `data/` —
   sem isso, um commit seu pode sobrescrever o banco do servidor por uma
   cópia antiga. Se usar `DATA_DIR`, ele está no disco do app (persiste).
3. Variáveis (token etc.) pelo painel/env do app; nunca no ZIP.
4. As ferramentas oficiais excluem `package-lock.json` do upload por padrão:
   mantenha-o (re-inclua) para instalação reproduzível, ou aceite derivação
   de versões dentro dos ranges do `package.json`.

Estado real: **não executado** em conta SquareCloud nesta etapa.

## Discloud (NÃO suportada hoje)

A doc oficial do fluxo Dockerfile exige código na imagem (UID 1000) e dados
**somente** no volume `/home/discloud` (cópias no build não persistem).
Com o nosso `DATA_DIR=/home/discloud/dados` e um Dockerfile equivalente ao
de `docker/` (ajustado ao volume e ao UID 1000), o caminho é **plausível**,
mas **não foi ensaiado na Discloud** — não afirmamos suporte. Testes ainda
necessários: build na plataforma, escrita no volume como UID 1000, restart.

## Pterodactyl / Pelican (receitas por linhagem — não validadas)

São projetos distintos: o egg genérico do **Pterodactyl** lista imagens até
Node 25; o do **Pelican** já lista Node 26. Em ambos, o startup padrão **não
compila TypeScript**. Caminho viável: subir o pacote de produção (ou `dist/`
pré-compilado) e configurar o startup como `node dist/index.js`, a string de
“done” casando com o log de boot (`Banco de dados conectado com sucesso!`),
e imagem Node 26. O disco do container persiste entre restarts nesses
painéis — confirme no seu provedor antes de confiar.

## Windows, macOS e ARM64 (não validados)

Nenhum ensaio foi executado nesses ambientes nesta etapa (sem máquina/qemu
disponível). O código usa caminhos relativos ao projeto e `node:sqlite`
embutido, então não há bloqueio arquitetural conhecido — mas instalação,
permissões (ACLs no Windows) e arquitetura ARM permanecem **não verificados**.
Não anunciamos suporte para eles até haver ensaio.
