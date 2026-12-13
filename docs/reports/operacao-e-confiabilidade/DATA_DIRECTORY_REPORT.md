# DATA_DIRECTORY_REPORT — GOV-SIONIX-013 (Etapa E)

## Semântica implementada (`src/core/data-dir.js` + `database.js`)

| Situação | Comportamento |
| --- | --- |
| `DATA_DIR` ausente | Histórico preservado: `<raiz>/data/sionix.db` (cwd irrelevante — resolução é por `__dirname`) |
| `DATA_DIR` vazio/em branco | **ERRO explícito** — nunca cai para o padrão em silêncio |
| Relativo (`dados/x`) | Resolvido contra a **raiz do projeto** (documentado; independe do cwd de lançamento) |
| Absoluto | Normalizado (sem barra final), usado como está |
| Inexistente | `ensureDataDir` cria `0700` (comportamento histórico mantido) |
| Arquivo no lugar / sem permissão | `createStore` falha; erro cita o caminho resolvido (explícito) ou `data/sionix.db` (padrão) + ponteiro p/ docs |
| Symlink | **Não seguido** p/ chmod (aviso no log, decisão do operador — volume linkado é legítimo); abertura prossegue |
| `DATA_DIR` == padrão explícito | Trata como padrão (sem guarda) |

## Guarda anti-banco-vazio (V4-R03)

`DATA_DIR` explícito **sem** `sionix.db` utilizável (ausente ou 0 bytes) **e**
com banco no caminho padrão → o bot **recusa iniciar**, sem criar/mover nada,
com mensagem nomeando os dois caminhos e a saída (`SIONIX_ALLOW_EMPTY_DATA_DIR=1`
para instalação nova intencional). Sem banco legado em lugar nenhum, primeiro
boot cria normalmente (log `Instalação nova: o banco será criado em ...`).

Justificativa: volume não montado/DATA_DIR digitado errado é o erro humano
clássico (#9.5) — criar um banco vazio e “funcionar” destruiria a confiança
e mascararia a perda. Instalação nova intencional continua possível com um
flag explícito, único e auditável no `.env`.

## O que mora junto (inventário — nada separado por acidente)

Banco (`sionix.db` + `-wal`/`-shm` do SQLite), outbox de auditoria
(`audit-outbox.jsonl`, precedência: `AUDIT_OUTBOX_PATH` explícita > `DATA_DIR`
> padrão histórico — semântica anterior preservada), e por consequência jobs/
settings/etc. (dentro do banco). Backups são do operador (CLI recebe caminhos).

## Evidências

- **Testes puros:** resolução (ausente/vazio/espaços/unicode/relativo×raiz),
  guarda (6 ramos com `statDb` injetado), precedência do outbox.
- **Integração (processos filhos):** DATA_DIR novo cria DB v7; reabertura sem
  flag após existir; segundo DATA_DIR independente; `DATA_DIR=` recusa;
  guarda real autossuficiente (fixture cria legado dummy em checkout limpo e limpa só o que criou — sem skip).
- **Container (Etapa K):** imagem `docker/Dockerfile`, volume `/data`:
  container1 cria warn no volume → removido → container2 (recriado) lê o
  mesmo banco (`doctor` exit 0, `report` warns=1). Volume novo vazio →
  `doctor` ERRO “banco não localizado” (sem falso sucesso).
- **Regression:** instalações sem DATA_DIR seguem byte-a-byte no mesmo
  caminho de antes (suíte legada verde, incl. outbox/migração existentes).

## Limites honestos

- Permissões POSIX (`0700`) não se aplicam ao Windows — nada é prometido lá.
- Symlink/junction de volume continua decisão do operador (aviso, sem chmod).
- `AUDIT_OUTBOX_PATH` relativo é ancorado no cwd do processo (herança histórica);
  um outbox compartilhado entre duas instalações c/
  `DATA_DIR` distintos acoplaria os replays — prefira caminho absoluto por instalação.
  Em erro de resolução de `DATA_DIR`, o outbox cai para o padrão histórico:
  inalcançável no boot normal (`database.js` recusa antes), registrado para
  não virar surpresa em uso embarcado da biblioteca.
- **Single-instance (V4-R04, avaliado — não implementado aqui):** a trava
  futura deve ser `flock` consultivo do SO sobre arquivo no diretório de
  dados (liberado pelo kernel no crash; imune a PID reutilizado e a
  namespaces de PID em container), nunca arquivo-PID com checagem manual.
  O Doctor ganhará o check quando o lock existir; até lá, duas instâncias
  dividem jobs por lease mas duplicam respostas de gateway (F-17).
- A guarda compara existência, não identidade da instalação: dois bancos
  SionixBot válidos são abertos pelo caminho configurado (é o comportamento
  correto p/ troca de hospedagem deliberada; backup continua obrigatório).

## Perda de volume: o que dá e o que não dá para detectar (V4-013-02)

| Cenário | Resultado | Evidência |
| --- | --- | --- |
| Instalação nova intencional (sem legado em lugar nenhum) | Abre e cria (log avisa) | testes de integração |
| Legado no caminho padrão + DATA_DIR vazio | **Recusa** (guarda) | teste de integração + unitários |
| DATA_DIR → banco existente | Abre | testes |
| DATA_DIR → diretório errado/vazio com legado presente | **Recusa** | guarda |
| Volume ausente (mount vazio) com legado fora do volume | **Recusa** se houver legado visível | guarda + Doctor ERRO |
| Volume substituído por outro vazio, sem legado visível | **Inconclusivo**: indistinguível de instalação nova — o log `Instalação nova` é o sinal; restauração de backup no caminho certo é a saída | limitação declarada |
| Volume totalmente perdido (nada em lugar nenhum) | **Não detectável** por construção: nenhum sistema distingue “nunca existiu” de “perdeu tudo” sem inventário externo | backup externo é o procedimento |
| Banco de outra instalação/incompatível | Identidade/schema recusam (backup/restore; `createStore` recusa schema futuro) | suíte |
| Mudança de hospedagem (copiar `data/`+`.env`/`DATA_DIR`) | Portável por desenho | guias |
| Restart/recriação c/ volume | Persiste | ensaio Docker GOV-013 |
| Reinstalação preservando volume | Persiste | idem |
| Reinstalação sem preservar volume | Volta ao caso “volume substituído” (inconclusivo sem legado) | limitação acima |

Nenhuma mensagem promete detecção universal de perda. A proteção é em
camadas: guarda quando há evidência local + Doctor apontando ausência +
backup externo verificado como recuperação real.
