# Hospedagem (HOSTING)

Onde o SionixBot é suportado de verdade — e onde **não** prometemos nada:

| Ambiente | Suporte | Observação |
| --- | --- | --- |
| Seu computador com Linux | Sim (ensaido) | O bot roda enquanto a janela/terminal estiver aberto |
| Seu computador com Windows ou macOS | Não ensaiado | JavaScript puro, deve funcionar — mas suporte formal só após ensaio (ver [./hospedagem.md](./hospedagem.md)) |
| Máquina Linux/VPS com Node.js suportado | Sim | Disco persistente para os dados + serviço (ex.: systemd) reiniciando o processo |
| Docker/Podman | Sim (receita validada) | Exige **volume persistente** para `DATA_DIR`; sem volume, recriar o contêiner apaga os dados |
| Serviços gratuitos que "dormem" ou apagam o disco | **Não** | A pasta de dados precisa existir sempre; se ela sumir, o bot volta como instalação nova |

Guias:

- Linux/VPS passo a passo (serviço, reinício, logs): [./instalacao/linux-vps.md](./instalacao/linux-vps.md)
- Docker/Podman: [./instalacao/docker.md](./instalacao/docker.md)
- Panorama de hospedagens: [./hospedagem.md](./hospedagem.md)
- Encerramento seguro e continuidade: [./manutencao/exclusividade-lock.md](./manutencao/exclusividade-lock.md)

Princípios que valem em qualquer ambiente: **menor privilégio** no Discord (nunca Administrator — [./permissoes.md](./permissoes.md)), segredos só no `.env` fora do repositório, backup fora da máquina ([BACKUP-RESTORE](./BACKUP-RESTORE.md)) e **uma só instância** por pasta de dados.
