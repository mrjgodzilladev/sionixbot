# SINGLE_INSTANCE_REPORT — GOV-SIONIX-014 (Etapas D/E/Q)

## Mecanismo escolhido

**Lock consultivo do SQLite sobre banco de lock dedicado**
(`src/core/instance-lock.js`): conexão ao `<DATA_DIR>/.sionix.lock.db`
(invisível às tabelas de negócio) mantendo `BEGIN EXCLUSIVE` aberta por toda
a vida do processo, com `busy_timeout=0` (disputa → `SQLITE_BUSY` imediato).

Por que este, entre as alternativas:

| Alternativa | Veredito |
| --- | --- |
| `flock` via binário util-linux | Rejeitado: ausente em macOS/Windows/alpinos mínimos; subprocesso é outro runtime para gerenciar |
| Lockfile `O_EXCL` + PID | Rejeitado como prova: arquivo residual pós-crash exige heurística de stale (PID reutilizado/ns de PID mentem); existência ≠ posse |
| PID + starttime/ps | Rejeitado: frágil e específico de SO p/ ganho marginal |
| **SQLite BEGIN EXCLUSIVE (lock DB dedicado)** | **Escolhido**: sem dependência nova, kernel libera no crash (inclusive SIGKILL), mesmo arquivo via symlink/volume é o mesmo domínio, funciona em container com volume compartilhado |
| Processo auxiliar/validador externo | Rejeitado: complexidade e nova superfície de falha sem necessidade |

## Ciclo de vida

- **Aquisição:** `database.js` resolve DATA_DIR + guarda anti-vazio →
  `ensureDataDir` → **adquire o lock** → só então `createStore` (migrações).
  Ocupado → `SB-LOCK-001`, exit sem abrir banco, sem migrar, sem conectar.
- **Manutenção:** transação aberta o tempo todo; a linha `(pid, acquired_at)`
  é informativa (diagnóstico), nunca a prova — a posse é a transação.
- **Liberação:** shutdown ordenado — drena jobs → drena operações → fecha
  Discord/Studio → fecha SQLite → **libera o lock por último**
  (`lifecycle.js: releaseLock` após `closeStore`).
- **Crash/SIGKILL:** o kernel encerra fds → SQLite libera; o arquivo pode
  restar, mas `probeInstanceLock` responde `free` (arquivo ≠ posse). Nenhuma
  limpeza por idade.

## Matriz de exclusividade por operação

| Operação | Exigência | Implementado |
| --- | --- | --- |
| Runtime do bot (index) | Exclusiva (via database.js) | ✅ aquisição pré-banco; liberação pós-store |
| Doctor básico (checks 1,2,3,5,6) | Nenhuma | ✅ rodam com bot ativo |
| Doctor integridade (check4) | Lock quando existe arquivo de lock; senão sinais+fingerprint | ✅ ocupado=BLOQUEADO; livre=detém durante leitura |
| Backup online (`data backup`) | Compatível (API do SQLite) | ✅ sem lock (testado com runtime vivo) |
| Restore (`data restore`) | Exclusiva no diretório destino | ✅ recusa SB-LOCK-001 se ocupado |
| Migração | Dentro do runtime já exclusivo | ✅ createStore só roda pós-lock |
| Import legado | Idem (boot) | ✅ |
| Planejador de privacidade | Exclusiva p/ leitura consistente | ✅ adquire; ocupado=SB-LOCK-001 |
| Support Report | Inspeção minimizada sem adquirir | ✅ só sonda existência/estado; nunca cria lock |
| Studio | Dentro do runtime autorizado | ✅ sem lock próprio |
| Registro de comandos | **Exige lock livre** (módulos de comando importam o `database.js` → adquire o lock e abre/migra o DB transitivamente) | ✅ recusa SB-LOCK-001 com a causa exibida; fluxo normal = bot parado (como na atualização) |

## Portabilidade (honesta)

| Ambiente | Estado |
| --- | --- |
| Linux local (host do mantenedor + containers) | **Validado** (processos reais, SIGKILL, symlinks, volumes) |
| Docker/Podman com volume compartilhado | **Validado** (dois containers não foram ensaiados disputando — mesmo mecanismo de arquivo no kernel é o do host; ensaio foi bot+volume) |
| macOS | Não validado (SQLite usa fcntl POSIX — plausível, sem ensaio) |
| Windows | Não validado (LockFileEx do SQLite; sem ensaio) |
| ARM64 | Não validado (sem ambiente) |
| Filesystem de rede (NFS/SMB) | **Não suportado como garantia**: locking SQLite sobre rede é historicamente frágil — documentado, não prometido |
| Hospedagens gerenciadas | Depende do volume ser local ao nó; receitas em `docs/hospedagem.md` |

Dois processos com **bancos diferentes** (mesmo token ou não) não são
detectados — a proteção é por conjunto de dados local, nunca detecção
global no Discord.

## Testes de concorrência/crash (processos reais)

`test/single-instance.test.js` (6 cenários, filhos via
`scripts/gov014-runtime-child.js`): segundo runtime recusado com hash do
banco intacto; SIGKILL×3 libera sem problema de residual; aliases por
symlink e `..` caem no mesmo domínio; DATA_DIRs independentes coexistem;
Doctor durante runtime vivo = BLOQUEADO no check4 e OK após saída limpa;
restore recusado sob lock enquanto backup online funciona.


---

## Adendo GOV-016 — identidade do arquivo de lock

Ensaio de substituição: renomear o arquivo detido permite a outro processo
adquirir um **novo** arquivo no caminho original enquanto o primeiro segue
detendo o inode renomeado (split-brain demonstrado em teste, exige
adulteração deliberada — documentado). Erros de aquisição são classificados
(busy × corrupto/IO) e o boot falha fechado com `SB-LOCK-002` para os
demais; remover o arquivo com a instância rodando não libera quem o detém
(posse é do inode aberto). Sem monitoramento/polling contínuo por desenho.
