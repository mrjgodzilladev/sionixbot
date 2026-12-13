# Instalação pelo pacote de produção (recomendado)

Para quem vai **usar** o bot (não desenvolver). O pacote já vem compilado — você não precisa de TypeScript nem das ferramentas de teste.

## Você precisa

- Node.js **22.18+, 24.x ou 26.13.1+** (recomendado: 26) — confira com `node -v`.
- O arquivo `sionixbot-production.tar.gz` e o `.sha256` ao lado dele, **fornecidos pelo mantenedor do projeto ou da sua organização** (o `SHA256SUMS` detalhado vai *dentro* do pacote). Ainda não há release pública para baixar: sem esse arquivo em mãos, o caminho é o [código-fonte](./codigo-fonte.md) (branch candidata) — não é atalho, é outro caminho documentado.
- Plataformas validadas: **Linux e containers**. Windows/macOS ainda não foram ensaiados — os comandos abaixo são de terminal Linux/macOS; no Windows 11, `tar` existe, mas prefira um ambiente Linux/WSL ou container até haver validação.

> Convenção desta documentação: trechos como `<pasta-extraida>` e `ID_DO_SERVIDOR` são **lugares para você escrever o seu valor real** (o nome da pasta onde você extraiu, o número do servidor). Nunca execute-os literalmente.

## Passos

```bash
# 1) conferir o arquivo baixado (se o .sha256 veio ao lado dele; cada arquivo deve dizer OK/SUCESSO)
sha256sum -c sionixbot-production.tar.gz.sha256   # no macOS: shasum -a 256 -c sionixbot-production.tar.gz.sha256

# 2) extrair em uma pasta só do bot e entrar nela
mkdir sionixbot
tar xzf sionixbot-production.tar.gz -C sionixbot
cd sionixbot

# 3) conferir os arquivos internos (o SHA256SUMS está DENTRO do pacote)
sha256sum -c SHA256SUMS
ls package.json                # checkpoint: a pasta certa contém package.json

# 4) instalar somente o necessário para rodar (sem ferramentas de dev)
npm ci --omit=dev --ignore-scripts

# 5) criar a aplicação no Discord (guia dedicado) e copiar token/IDs para o .env
cp .env.example .env           # edite com um editor de texto; NO WINDOWS, atenção p/ não virar ".env.txt"
                               # (mostre extensões no Explorador ou renomeie com cuidado)
#    -> preencha DISCORD_TOKEN, DISCORD_APPLICATION_ID e GUILD_ID com os valores do Portal

# 6) diagnóstico antes de ligar (não altera nada; [OK] em token NÃO prova que ele conecta)
npm run doctor

# 7) autorizar o bot no servidor e registrar comandos (guia do Discord)
npm run commands:register -- --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO

# 8) iniciar
npm start
```

No `.env`: uma variável por linha (`CHAVE=valor`), sem aspas ao redor do token, sem espaços antes/depois do `=`.

Depois, no Discord: `/setup` → configurar módulos → `/config ver` para conferir → um `/ping` de teste.

## O que vem no pacote

`dist/` (programa compilado), `web/` (Studio), `package.json` de produção, `package-lock.json`, exemplos de configuração, `LICENSE`, guias essenciais e o SBOM de dependências. Não vem: código-fonte de teste, QA Engine, bancos ou credenciais.

## Erros comuns aqui

- **`tsc: comando não encontrado`** ao rodar `npm start`: você está no pacote errado (código-fonte sem instalar dev) ou extraiu pacote incompleto. No pacote de produção o start **não** compila nada.
- **Doctor acusa Node fora da faixa**: instale a versão indicada e rode de novo.
- **Comandos não aparecem no Discord**: faltou o registro de comandos (passo 7) ou os IDs do comando divergem do `.env`.
