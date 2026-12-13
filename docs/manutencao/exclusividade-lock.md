# Exclusividade: uma instância por conjunto de dados

## Por que isso existe

Duas cópias do bot sobre os mesmos dados executariam lembretes em dobro, brigariam por configurações e misturariam auditoria. Para evitar, o SionixBot mantém uma **exclusividade operacional**: enquanto uma instância está de pé sobre um `DATA_DIR`, outra que aponte para os mesmos dados é recusada com `SB-LOCK-001` — antes de abrir/migrar o banco ou conectar em qualquer coisa.

Isto é diferente de um arquivo de texto com um número de processo: quem detém a exclusividade é a conexão aberta ao banco de lock (`.sionix.lock.db` dentro do `DATA_DIR`), resolvida pelo sistema operacional. Por isso:

- **Crash/SIGKILL não deixam lock preso**: o sistema libera tudo ao encerrar o processo. O arquivo pode continuar no disco — arquivo residual **não** significa bot rodando.
- **Encerrar normalmente** (Ctrl+C/SIGTERM) libera só depois de drenar tarefas e fechar o banco — uma nova instância durante esse intervalo ainda é recusada, como deve ser.
- O Doctor pode adquirir a exclusividade só para ler com segurança; se o bot estiver rodando, ele **não** tenta forçar nada: marca o check como BLOQUEADO e segue o resto.

## Avisos obrigatórios

- **Não apague o arquivo de lock com o bot funcionando.** Apagar/renomear/substituir o arquivo detido divide o domínio: outra instância pode adquirir um arquivo novo enquanto a primeira continua operando sobre o inode antigo.
- **Não mova nem substitua** `.sionix.lock.db` durante a operação. Se ele corromper com tudo parado, o erro será `SB-LOCK-002` — só então, **certificando-se de que nenhuma instância está rodando**, remova o arquivo corrompido e rode o Doctor.
- **Não crie hardlinks** de `sionix.db` entre `DATA_DIR`s diferentes: cada caminho teria seu próprio lock e sidecars (`-wal/-shm`) divergentes sobre o mesmo arquivo — escritas concorrentes inseguras.
- **Não compartilhe o outbox** (`AUDIT_OUTBOX_PATH`) entre instalações independentes: auditorias se misturam e podem ser aplicadas na instalação errada. Cada instalação usa seu `DATA_DIR`/outbox próprios (o bot avisa se o outbox configurado mora fora do `DATA_DIR`).
- Duas instalações com **bancos diferentes** (inclusive com o mesmo token) não são detectadas por este mecanismo — ele protege um conjunto de dados local, não “o bot no Discord” em geral.
- Filesystems de rede (NFS/SMB) **não são garantia**: locks do SQLite sobre rede são frágeis — a proteção foi validada em disco local e volumes de container.

## Operações e exclusividade

| Operação | Comportamento |
| --- | --- |
| Iniciar o bot | Exige exclusividade livre |
| Doctor (checks básicos) | Roda sem tocar no banco |
| Doctor (integridade) | BLOQUEADO com bot ativo; lê com exclusividade quando está livre |
| Backup online | Permitido com bot ativo (consistente por construção) |
| Restore | Recusado com bot ativo no destino |
| Registrar comandos | Exige lock livre (abre o banco via módulos) — pare o bot antes |
| Support Report | Não adquire lock; só sonda o estado |

## “Apago o lock para resolver?”

Não. Se o erro é `SB-LOCK-001`, existe instância operando sobre estes dados: encerre-a corretamente. Se o erro é `SB-LOCK-002` (arquivo corrompido/permissão/espaço), confirme que **nenhuma** instância está rodando (nem em outro container com o mesmo volume), rode o Doctor, e só então trate o arquivo.
