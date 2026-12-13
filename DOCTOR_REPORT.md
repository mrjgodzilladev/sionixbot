# DOCTOR_REPORT — GOV-SIONIX-013 (Etapa F)

Comando: `npm run doctor` (também `node dist/doctor.js [raiz] [--json]`).
Offline, sob demanda, sem serviços residentes. Não importa discord.js, não
carrega `config.js`, não inicia bot/Studio, não registra comandos.

## Checks implementados (1–6 da Etapa F)

1. **Ambiente** — Node na política (`inPolicy`: 22.18+, 24.x, 26.13.1+),
   SO/arch; adaptador SQLite carregável (falha vira ERRO claro, não crash).
2. **Configuração** — `.env` na raiz (chaves parseadas localmente; valores
   secretos nunca impressos); token presente ≠ placeholder (validade real
   só na conexão — o texto diz isso); formato de IDs; flags de Studio.
3. **Diretório de dados** — caminho resolvido + fonte (padrão/`DATA_DIR`),
   tipo/symlink/permissões POSIX, guarda anti-banco-vazio replicada como ERRO.
4. **Banco SQLite** — ver “somente leitura de verdade” abaixo.
5. **Permissões e armazenamento** — leitura do diretório (sem arquivo de
   prova: nada é criado), espaço livre via `statfs` quando disponível.
6. **Preparação operacional** — `dist/index.js` compilado presente,
   `discord.js` instalado, versão do `package.json`, backups localizados
   **sem** tratá-los como íntegros (texto explícito).

Exit codes: `0` sem erros (avisos ok) · `1` qualquer ERRO · `2` sem ERRO mas
com BLOQUEADO. JSON estável (`tool/version/node/platform/root/dataDir/
checks[]/summary/exitCode`), padrão continua humano.

## Somente-leitura de verdade (V4-R05) — achado e correção em ensaio

O open read-only comum de um banco WAL **cria** `-shm`/`-wal` residuais
(medido em teste: hash/listing mudavam). Correção do Doctor:

- WAL com conteúdo (`size>0`) → **BLOQUEADO** sem abrir (guia: pare o bot ou
  use `npm run data -- report`).
- WAL ausente/vazio → abre com `immutable=1` por URI de arquivo
  (`pathToFileURL` — espaços/unicode seguros): lê sem criar nada.
- Banco ausente → **não é aberto** (o read-only nem criaria, mas a checagem
  de existência vem antes por clareza) e certamente nada é criado.

Testes provam por hash SHA-256 do arquivo + listing do diretório antes/depois
(mutação zero), canário de segredo ausente de stdout/JSON, e ausência de
resíduo `-shm/-wal` inclusive em caminho com espaços e unicode.

## Saída real (pacote de produção, fixture válida — excerto)

```
SionixBot Doctor
Diagnóstico somente leitura de: /tmp/.../prodval

[OK] Ambiente: Node.js v26.13.1 compatível. linux x64
[OK] Configuração: arquivo .env encontrado. DISCORD_TOKEN presente (...)
[OK] Diretório de dados: caminho resolvido: .../dados (DATA_DIR explícito). banco localizado.
[OK] Banco SQLite: integridade quick_check ok. schema user_version=7 (suportado até 7). ...
[OK] Permissões e armazenamento: espaço livre ≈13 GiB.
[OK] Preparação operacional: versão 3.0.0. nenhum backup localizado em backups/.

Nenhum erro encontrado. (Avisos acima não impedem a inicialização.)
Nenhum arquivo foi alterado por este diagnóstico.
```

Tempo típico: ~30 ms. `npm run doctor` no repo do mantenedor (sem `.env`)
retorna exit 1 com a orientação correta — comportamento esperado.


## Adendo GOV-013C — concorrência (V4-013-01)

`immutable=1` sozinho pressupunha banco inativo. O check 4 agora: (1) recusa
sem abrir se WAL tiver conteúdo **ou** `-shm` existir (conexão aberta ou
fechamento não limpo); (2) lê via `immutable=1` com fingerprint SHA-256 do
arquivo antes/depois; (3) se o principal mudar ou WAL/SHM surgirem durante a
leitura, descarta tudo como BLOQUEADO. WAL vazio/ausente **não** prova
inatividade — é melhor-esforço honesto até a trava single-instance do
GOV-014 provar exclusividade. Testes: `-shm` presente e escritor vivo em
processo filho real (insert contínuo) → BLOQUEADO, banco intocado pelo Doctor.


---

## Adendo GOV-SIONIX-014 — exclusividade integrada

Com arquivo de lock presente, o Doctor adquire a exclusividade durante o
check 4 (ocupado = BLOQUEADO SB-LOCK-001; livre = detém, lê com fingerprint
e libera). Sem arquivo de lock, mantém sinais+fingerprint e declara a
limitação no detalhe. Escritor externo não cooperativo continua coberto
pelos sinais, sem garantia absoluta (ver `SINGLE_INSTANCE_REPORT.md`).


---

## Adendo GOV-SIONIX-016

Sem arquivo de lock, o check 4 agora conclui como **AVISO** (leitura
consistente por fingerprint, sem exclusividade comprovada) em vez de OK —
nenhum falso PASS de integridade. Com lock presente, adquire-e-libera como
antes. O ramo WAL/SHM libera o handle adquirido.
