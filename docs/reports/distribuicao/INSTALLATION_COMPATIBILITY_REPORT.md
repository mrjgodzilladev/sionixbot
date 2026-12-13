# INSTALLATION_COMPATIBILITY_REPORT — GOV-SIONIX-012 (Etapa E)

## 1. Matriz de plataformas (evidência, não promessa)

| Plataforma | Classificação | Base |
| --- | --- | --- |
| Linux x86_64 · Node 26.13.1 (dev+CI Ubuntu 24.04) | **Suportada e testada** | 138/138 + Playwright + CI remota (E-01) |
| Linux x86_64 · Node 26.15 LTS em Alpine (container) | **Compatibilidade parcial comprovada** | Store+migrações+backup+jobs PASS; install completo+build+boot até checagem de token PASS (E-09). Discord real: 🧪 |
| Linux · Node 24.24 LTS (container) | **Incompatível hoje (crash)** | `Database is not a constructor` — exporta só `DatabaseSync` (E-09) |
| Linux · Node 22.24 LTS / 25.9 (probe) | **Incompatível hoje** | Mesma ausência do alias `Database`; 22 ainda `ExperimentalWarning` (E-09) |
| Windows 11 | Documentada, não testada | Caminhos com espaços não exercitados; `ensureDataDir` usa chmod POSIX (no-op gracioso no Windows, não verificado) |
| macOS (Intel/Apple Silicon) | Documentada, não testada | Idem |
| ARM64 (Raspberry Pi, hosts ARM) | Documentada, não testada | Ensaio arm64 indisponível neste ambiente (sem qemu/binfmt — E-09b); `node:sqlite` é embutido (sem compilação nativa) |
| Docker (imagem própria) | Experimental (proposta ensaiada) | Não há Dockerfile no repo; smoke em `node:26-alpine` PASS (E-09). Persistência exige volume/symlink (ver §3) |
| VPS Debian/Ubuntu | Suportada por equivalência | Mesmo ambiente da CI/dev; sem ensaio de VPS real nesta etapa |
| SquareCloud | **Não funciona com o tarball atual (P0)** | Sem `dist/` + `NODE_ENV=production` sem `typescript` → nem default nem START com build (E-03). Com `dist/` pré-compilado: viável (ver §4) |
| Discloud (fluxo Dockerfile) | **Não suportada hoje**; caminho plausível não ensaiado na plataforma | Código `/app` UID 1000; dados só persistem em `/home/discloud`. Nosso `data/` é `<root>/data` → reconstrução apaga o DB. Symlink provado **localmente** (E-05), não na Discloud (build→volume, ownership UID 1000): exige Dockerfile+`DATA_DIR` (P0-3) ensaiado na plataforma ou declarar não-suportada |
| Discloud (fluxo padrão ZIP) | Não ensaiado | Requer `discloud.config`; RAM default 100 MB < RSS observado (~70 MB + overhead) |
| Pterodactyl/Pelican (egg genérico) | **Não funciona out-of-box (P1)** | Linhagens separadas: `pterodactyl/generic-eggs` lista Yolks até `nodejs_25`; `pelican-eggs/generic` **já lista `nodejs_26`**. O bloqueio é o startup sem build (não só a imagem): exige comando custom `npm run build && node dist/index.js` (com devDeps; Yolks traz typescript global) + string de “done” |
| Hospedagem com disco efêmero sem volume | Não suportada de fato | DB em `<root>/data` some na reconstrução; usar volume+symlink ou `DATA_DIR` (proposta Fase 1) |
| Baixa memória (<256 MB) | Experimental | RSS ocioso ≈70 MB medido; SquareCloud mínimo p/ bot = 256 MB (doc oficial) |
| Proxy/rede restrita | Não suportada p/ bot (gateway) | Bot precisa de saída WSS p/ Discord; Studio atrás de proxy tem guia em docs/autenticacao.md (não ensaiado real) |

## 2. O bloqueio Node 22/24 (detalhe técnico)

- `require('node:sqlite')` aparece em **3 arquivos** do produto
  (`src/core/store.js`, `src/core/sqlite-backup.js`, `src/data-cli.js`),
  todos com `const { Database } = require('node:sqlite')`.
- Probes (E-09): Node 22.24.0, 24.24.0 e 25.9.0 exportam
  `DatabaseSync, StatementSync, backup` — **sem** o alias `Database`.
  Node 26.15.0 exporta `Database` (primário; `DatabaseSync` virou alias).
- Resultado em 22/24: `TypeError: Database is not a constructor` com stack —
  mensagem inútil para iniciante, e `engines: ^26.13.1` só gera *warning* no
  npm (não bloqueia), então o usuário instala, quebra no boot e não entende.
- `node:sqlite` está sem flag desde v22.13.0/v23.4.0; estabilidade **1.2
  (Release Candidate desde v25.7)** nas docs v24–v26 consultadas (a doc da
  branch `main`, não lançada, já marca Stable). A opção `timeout` de
  `Database` (usada em `store.js`) só existe desde v22.16.0/v24.0.0.
  `backup()` existe em 22/24/26.
- **Correção proporcional (Fase 1, P0→P1 após shim):** alias defensivo nos 3
  imports (`DatabaseSync` como fallback — suficiente como shim), alargar
  `engines` para `>=22.18.0 <27` **somente após** matriz verde 22/24/26 nos
  ensaios, manter 26.13.1 como referência de CI. Impacto: nenhum no runtime
  atual; destrava praticamente toda hospedagem LTS existente (24 é
  Maintenance LTS até 2028-04; 22 até 2027-04; 26 LTS até 2029-04 — nodejs/Release).

## 3. Persistência: a suposição que quebra em Docker/hosts

- Caminhos fixos relativos ao código: `data/sionix.db`, `data/audit-outbox.jsonl`
  (este aceita `AUDIT_OUTBOX_PATH`), `.env` e `config.json` na raiz.
  **Não há `DATA_DIR`** — em imagem Docker reconstruída, `<root>/data` volta
  ao estado do build (vazio): perda total silenciosa.
- Mitigação provada (E-05): `data/` como symlink p/ volume funciona (WARN no
  log, sem ajuste de permissão no alvo). Não documentada hoje.
- Permissões: backup/restore criam destino `0600` (`wx`), mas o DB principal
  nasce com permissão default do processo (644 típico) — em host compartilhado,
  outros usuários locais leem o banco. Doctor deve checar (Fase 1).
- Proposta: variável `DATA_DIR` (precedente: `AUDIT_OUTBOX_PATH`) + guias por
  host (volume Discloud `/home/discloud`, ignore-file SquareCloud, volume
  Pterodactyl `/home/container` persistente por desenho).

## 4. SquareCloud / Discloud / Pterodactyl (fatos das docs oficiais, consulta 2026-12-12)

- **SquareCloud** (`docs.squarecloud.app`): app bot sem `SUBDOMAIN`, mínimo
  256 MB RAM, disco 10 GB persiste em restart; **commit sobrescreve arquivos
  de mesmo nome** (DB no ZIP = regressão de dados!) → exige `squarecloud.ignore`
  p/ `data/sionix.db*`. Sem fase de build; `NODE_ENV=production` omite
  devDeps; as ferramentas oficiais (CLI/extensão) excluem o lockfile do
  upload por padrão (versões derivam de `^14.16.3` → 14.28.x em vez do lock
  14.27.0), salvo re-incluir com `!package-lock.json` no ignore (upload manual
  pelo dashboard não lê `squarecloud.ignore`). O runtime Node oficial
  (`VERSION=recommended|latest`) já é a linha **26.15.0** — logo o bloqueio
  SquareCloud é `dist/`/`tsc` (E-03), não Node 22/24. Exige `squarecloud.app`
  na raiz (`MAIN`/`MEMORY`/`VERSION`/`DISPLAY_NAME`; `START` curto).
  Caminho viável: asset com `dist/` pré-compilado + `MAIN=dist/index.js`.
- **Discloud** (`docs.discloud.com`, fluxo Dockerfile): código na imagem
  (`/app`, UID 1000), dados **somente** no volume `/home/discloud`;
  `COPY` p/ o volume no build não persiste. Sem Dockerfile no repo hoje.
- **Pterodactyl/Pelican**: disco do container persiste entre restarts
  (bom p/ SQLite). Na linhagem `pterodactyl/generic-eggs`, as imagens Yolks
  listadas vão até `nodejs_25`; na linhagem Pelican (`pelican-eggs/generic`)
  já existe `nodejs_26`. Em ambas, o startup padrão não compila TypeScript:
  exige comando customizado — documentar, não presumir “funciona”.

## 5. Outros fatores de instalação investigados

- **Versões:** README pede Node 26.13.1 **e npm 12.2.3 exatos**. npm exato é
  atrito desnecessário (lockfile é a fonte de reprodutibilidade); Node exato
  vira obsoleto a cada patch (26.15 já é atual). Trocar por faixas + `.nvmrc`.
- **Caminhos com espaços/internacionais:** caminhos via `path.join(__dirname)` —
  sem ensaio em Windows/macOS; risco residual baixo no código, alto no
  terminal do usuário (aspas). Knowledge Center deve ensinar.
- **Porta ocupada:** Studio default 3840 loopback; conflito → erro de bind
  cru do `node:http` no log (não ensaiado real). Doctor checa porta livre.
- **Falta de espaço/disco cheio:** backup recusa e remove parcial (E-08);
  escrita contínua do bot falha com erro SQLite em inglês — catalogar (Fase 3).
- **Interrupção de install:** `npm ci` repetido é idempotente (comportamento
  npm padrão; CI usa `--ignore-scripts`).
- **Sem admin:** instalar sob `$HOME` funciona (dev provou); serviços
  systemd/PM2 exigem admin em alguns hosts — guias por perfil (Fase 5).

## 6. Veredito da Etapa E

Suporte real comprovado é **estreito**: Linux x86_64 + Node 26 (qualquer patch
26.x, ensaiado 26.13.1 e 26.15-alpine) + disco persistente + build completo
(com devDeps). Todo o resto é extrapolação. Isso é defensável para uma
candidata — indefensável se publicado como “instale em qualquer lugar”.


---

## Adendo GOV-SIONIX-013

Mudanças de estado desde a auditoria: Node 22.18+/24.x passaram a ser
suportados e testados (adaptador + matriz); `DATA_DIR` implementado com
guarda (Docker ensaiado localmente com volume; Discloud segue **não
suportada** até ensaio na plataforma); pacote de produção com `dist/`
resolve o caminho SquareCloud/Pterodactyl *documentado* (execução nas
plataformas continua não validada). Windows/macOS/ARM64: ainda não ensaiados.
