# Instalação (INSTALL)

Três caminhos, conforme o seu perfil. Todos terminam no mesmo lugar: `.env` preenchido, `npm run doctor` limpo e `npm start` funcionando ([QUICKSTART](./QUICKSTART.md)).

| Caminho | Para quem | Dependências |
| --- | --- | --- |
| **Pacote de produção** | Quem só quer usar o bot | `npm ci --omit=dev --ignore-scripts` |
| **Código-fonte** | Quem quer estudar, mudar ou contribuir | `npm ci --ignore-scripts` (inclui ferramentas de desenvolvimento) |
| **Docker/Podman** | Quem já usa contêineres | imagem + volume persistente de dados |

Guias detalhados:

- Pacote de produção (downloads, checksums, o que tem dentro): [./instalacao/pacote-de-producao.md](./instalacao/pacote-de-producao.md)
- Código-fonte (clonar, compilar, rodar do zero): [./instalacao/codigo-fonte.md](./instalacao/codigo-fonte.md)
- Docker/Podman: [./instalacao/docker.md](./instalacao/docker.md)
- Linux/VPS: [./instalacao/linux-vps.md](./instalacao/linux-vps.md) · panorama em [./hospedagem.md](./hospedagem.md)

Requisitos em todos os caminhos: Node.js 22.18.x, 24.x ou 26.13.1+ (outras faixas são recusadas na inicialização, com mensagem clara). O bot roda uma **única instância** por pasta de dados — se já houver outro bot usando os mesmos dados, a subida é recusada em vez de corromper o banco ([./manutencao/exclusividade-lock.md](./manutencao/exclusividade-lock.md)).
