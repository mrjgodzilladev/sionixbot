# Criptografia de infraestrutura (guia do operador)

O SionixBot usa SQLite nativo em texto claro no filesystem: o produto
**não** cifra o banco por conta própria (sem SQLCipher, sem criptografia
caseira). A proteção em repouso é da camada de infraestrutura do operador —
disco/volume criptografado e backups cifrados — combinada às permissões
restritas do diretório de dados (0700/0600), que **não** equivalem a
criptografia.

## O que precisa estar protegido

- `sionix.db`, `-wal` e `-shm` (mesmo conteúdo do banco);
- a outbox de auditoria (`audit-outbox.jsonl`, inclusive quando
  `AUDIT_OUTBOX_PATH` aponta para fora do `DATA_DIR`);
- backups e arquivos de restauração (procedimento próprio:
  [backup criptografado](../privacidade/backup-criptografado.md));
- `.env` e client secrets (permissão restritiva + cofre do provedor quando
  houver; nunca em repositório);
- relatórios/recibos administrativos que você optar por guardar.

Swap, hibernação, core dumps e snapshots do provedor também podem conter
fragmentos: considere-os no seu modelo de ameaça, sem presumir cobertura.

## Por ambiente (verifique, não presuma)

| Ambiente | Controle típico | Como verificar |
| --- | --- | --- |
| Linux/VPS próprio | LUKS/dm-crypt no volume do `DATA_DIR` | `lsblk -o NAME,TYPE,FSTYPE,MOUNTPOINTS` e `cryptsetup status <dispositivo>` (requer privilégio no host) |
| VPS gerenciada | Criptografia do provedor **e/ou** volume do operador | Documentação/contrato público do provedor: cobertura de snapshots, gestão de chaves, quem acessa |
| Docker/Podman | O volume nomeado/bind mount **não** é criptografado por si só: vale a proteção do armazenamento subjacente | Confira onde o volume mora no host e proteja esse caminho (inclui outbox externa e backups fora do container) |
| Windows | BitLocker ou equivalente cobrindo os caminhos usados | Painel/ferramentas do sistema; caminhos fora do volume protegido ficam de fora |
| macOS | FileVault ou equivalente | Preferências do sistema; idem quanto a caminhos externos |

Hospedagens gerenciadas (SquareCloud e outras) só contam quando a garantia
for publicamente comprovável para a sua instalação; “armazenamento
persistente/privado” não significa criptografado. Não promovemos plataforma
alguma a oficialmente suportada sem ensaio.

## Verificação com o Doctor

`npm run doctor` inclui o check **Proteção de armazenamento**, que procura
sinal verificável (dispositivo dm-crypt cobrindo o `DATA_DIR`) e sinaliza
quando a outbox configurada mora fora do `DATA_DIR`. Os estados possíveis
são honestos por desenho:

- **OK**: sinal verificável no escopo (ainda confirme chaves/escopo no host);
- **AVISO / NÃO VERIFICADA**: nenhuma evidência determinada neste ambiente —
  ausência de evidência **não** é evidência de ausência de cifra, e
  declaração do operador não é comprovação técnica.

Não existe configuração `ENCRYPTION=true` no produto: variável não é prova.

## Limites que nenhum destes controles resolve

Criptografia de disco/volume não protege contra administrador do host que já
controla a máquina, processo comprometido em execução ou acesso à memória.
Ela protege mídia roubada/desligada, cópia de volume parado, snapshots e
backups perdidos — combinada a chaves separadas dos dados e a backups
cifrados, é a camada proporcional para este produto.
