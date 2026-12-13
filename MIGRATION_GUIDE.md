# MIGRATION_GUIDE — atualizar o SionixBot sem perder dados (guia canônico)

> Este é **o** guia de atualização/migração/recuperação. (`docs/migracao.md`
> é só um atalho para cá.) Leia inteiro antes de tocar na instalação real.
> Regra de ouro: **nunca** aplique a atualização sobre o único banco real sem
> backup verificado e ensaio sobre uma cópia.

## 0. Antes de começar — alertas importantes

- **Clones antigos (anteriores à remediação do histórico, out/2026):** o
  histórico público foi reescrito uma vez. Um clone antigo **não** atualiza
  com `git pull` limpo — ele diverge. Não force com `reset --hard` nem descarte
  alterações sem entender. O caminho seguro é um **checkout novo** (pasta nova)
  e copiar manualmente só `.env`, `data/` (ou `DATA_DIR`) e arquivos seus.
- **Decisão primeiro:** o alvo é a **candidata 3.0.0 (sem release pública ainda)**. Se você não quer ser early adopter, aguarde a release em vez de migrar agora — o guia vale para quando ela existir.
- **Não há botão mágico:** a atualização é manual e assistida (passos abaixo).
  Se algo falhar no meio, pare e use a seção de rollback.
- **Restaurar banco não desfaz o Discord:** bans, canais, cargos e mensagens
  já alterados lá fora continuam alterados. Depois de qualquer rollback,
  revise manualmente no Discord (tickets abertos, bans recentes, fila).

## 1. Identifique sua instalação (2 min)

```bash
node -v                     # suportado: 22.18+, 24.x ou 26.13.1+ (recomendado: 26)
npm run doctor -- <pasta-da-instalacao-antiga>   # do checkout novo, diagnóstico somente-leitura da antiga (não muda nada)
git status                  # se for clone Git: anota arquivos modificados (seus!)
```

Anote: versão atual, onde mora o banco (`data/sionix.db` ou seu `DATA_DIR`),
e a lista de arquivos que você modificou (código, configs, assets). Essas
modificações **não** serão migradas automaticamente — compare e reaplique à mão.
Sem Git (instalação por ZIP), monte a lista comparando a pasta atual com um
ZIP limpo da sua versão e anotando os arquivos diferentes — são esses que
você precisará reaplicar à mão.

Confira as chaves do seu `.env` **sem expor valores** (o token é segredo):

```bash
diff <(cut -d= -f1 .env.example | grep -v '^#' | grep -v '^$' | sort) \
     <(cut -d= -f1 .env | grep -v '^#' | grep -v '^$' | sort)
```

Variáveis novas no exemplo devem ser adicionadas ao seu `.env` (nunca
substitua o `.env` inteiro pelo exemplo — você perderia o token).

> **Equivalentes no Windows (PowerShell):** `diff <(cut…)` → compare só os nomes das chaves com
> `Compare-Object (Get-Content .env.example | ForEach-Object { ($_ -split '=')[0] }) (Get-Content .env | ForEach-Object { ($_ -split '=')[0] })`;
> `mkdir -p backups` → `New-Item -ItemType Directory -Force backups`; `/tmp/ensaio.db` → `$env:TEMP\ensaio.db`;
> prefixo `VAR=valor comando` → `$env:VAR='valor'; comando`. Os caminhos e comandos do bot em si são os mesmos.

## 2. Backup verificado (com o bot parado)

A 2.1.0 legada **não tem** `npm run data`. O backup é feito pela CLI da
versão **nova**, sobre uma cópia parada da instalação antiga:

```bash
# 1) pare o bot antigo (Ctrl+C/SIGTERM) e confirme que encerrou
# 2) obtenha a candidata em PASTA NOVA (checkout Git ou pacote descompactado)
#    e deixe-a pronta (para pacote: npm ci --omit=dev; para código-fonte: npm ci + npm run build).
#    Este checkout será a pasta da instalação nova no passo 4 — não é um terceiro lugar:
cd <checkout-novo-da-candidata>    # <- rode os comandos abaixo DESTA pasta
mkdir -p -m 700 backups
npm run data -- backup <caminho-do-banco-antigo> backups/pre-update.db
npm run data -- report <caminho-do-banco-antigo>   # guarde a saída: é o inventário
```

Se seu banco mora em `DATA_DIR`, use esse caminho nos dois comandos.
Backup bom = o comando termina sem erro **e** o restore de teste (§3)
confere. Guarde também o `.env` (é segredo — trate como tal) e a lista de
modificações do passo 1. Copie o backup para **fora** da hospedagem/pasta
que será substituída.

## 3. Ensaio sobre uma cópia (obrigatório)

Nunca ensaie no banco real — e nunca copie só o arquivo principal se a
parada não foi limpa (o `-wal` pode conter dados). A fonte do ensaio é o
**produto do backup do passo 2** (consistente por construção):

```bash
cp backups/pre-update.db /tmp/ensaio.db
npm run data -- report /tmp/ensaio.db   # inventário da cópia (ainda não migrada)
node -e "const {createStore}=require('./dist/core/store'); const db=createStore('/tmp/ensaio.db'); db.raw.close()"
npm run data -- report /tmp/ensaio.db   # migrada: compare com o inventário do passo 2
```
(O `node -e` roda **da raiz do checkout**, onde `dist/` existe — no pacote de produção também.)

Confira as exceções conhecidas (não são erros): tickets duplicados abertos
são reconciliados (o mais antigo fica aberto); lembretes/sorteios legados
vencidos viram tarefas e dispararão na subida — lembretes vencidos podem
chegar em rajada como DMs atrasadas, e jobs são *at-least-once*: uma queda
entre o envio e a baixa pode repetir a DM ao retomar (duplicidade rara e
limitada a lembretes); tempbans da 2.1.0 ficam para
revisão manual (nada desbana sozinho); painéis de cargos antigos ficam
suspensos (recriar com `/rolebutton`); canais duplicados no Discord continuam
existindo até você apagá-los manualmente.

## 4. Troca controlada

1. Pare o bot (se ainda não parou). Confirme que o processo encerrou.
2. Prepare a versão nova **em pasta separada** (descompacte o pacote ou clone novo).
3. Instale nela: pacote de produção → `npm ci --omit=dev --ignore-scripts`;
   código-fonte → `npm ci --ignore-scripts && npm run build`.
4. Traga só o que é seu: `.env` (com as chaves novas do passo 1), o banco
   (ou aponte `DATA_DIR` para onde ele mora), `config.json` legado se houver,
   e reaplique suas modificações de código conferindo os conflitos.
5. Rode `npm run doctor` na instalação nova. Tudo `[OK]`/avisos explicados?
6. Suba o bot **uma vez** e confira no Discord: `/config ver`, `/status`,
   um ticket de teste, a fila de tarefas. Só então considere concluído.

> Mudança de pasta/`DATA_DIR`: se o `DATA_DIR` novo não contiver banco mas
> existir banco no `data/` padrão, o bot **recusa** iniciar (proteção contra
> volume errado). Corrija o caminho — para instalação nova intencional,
> defina `SIONIX_ALLOW_EMPTY_DATA_DIR=1` uma vez.

## 5. Configuração legada (opcional, uma única vez)

Se existir `config.json` da 2.1.0 e ele for da guild certa:

```bash
IMPORT_LEGACY_CONFIG=1 GUILD_ID=<id-da-guild> npm start
```

Importa com `INSERT OR IGNORE` (não sobrescreve o que já existe). Depois
volte `IMPORT_LEGACY_CONFIG=0` **no `.env`** e remova o `config.json` do
ambiente (copie/guarda uma cópia privada antes, se quiser mantê-lo para rollback).

## 6. Painéis antigos

- **Cargos:** painéis pré-aprovação ficam suspensos de propósito; recrie com
  `/rolebutton` revisando as permissões atuais do cargo.
- **Tickets:** o painel antigo continua abrindo (valida contra o estado
  atual). Órfãos da reconciliação aparecem no diagnóstico do Studio.

## 7. Rollback (voltar atrás com segurança)

Rollback **não** é só trocar o código: é voltar o conjunto inteiro.

1. Pare o bot novo.
2. Restaure o backup pré-update verificado para um arquivo novo:
   `npm run data -- restore backups/pre-update.db data/sionix.rollback.db`
3. Volte o código/deps/config da versão anterior (pasta antiga preservada).
4. Aponte `data/` (ou `DATA_DIR`) para o banco restaurado, **preservando** o
   banco degradado atual para diagnóstico (não apague).
5. Reabra e revise no Discord: o que foi feito lá fora depois do backup
   **não** volta com o restore (bans, canais, cargos, tickets resolvidos).
   Refaça manualmente o que precisar e reexecute exclusões já pedidas.

## 8. Recuperação de instalação interrompida

- Queda durante a migração do banco: a transação desfaz tudo; subir de novo conclui.
- `npm ci` interrompido: repetir (é idempotente).
- Banco acima de 256 MiB ou corrompido: o bot recusa subir com diagnóstico —
  restaure do backup (passo 7) em vez de forçar a abertura.
- `DATA_DIR` removido/trocado por engano: o bot recusa pelo guarda do passo 4;
  corrija o caminho ou restaure o backup no caminho esperado.

## 9. Hospedagem

Volumes efêmeros perdem tudo a cada rebuild. Veja `docs/hospedagem.md` (Linux/VPS,
Docker, SquareCloud, Discloud, Pterodactyl/Pelican) antes de escolher onde rodar.
