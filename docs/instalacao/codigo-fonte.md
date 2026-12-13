# Instalação pelo código-fonte (desenvolvedores)

Para quem vai **estudar, modificar ou testar** — inclui testes, QA Engine e ferramentas de desenvolvimento. Para uso comum, prefira o [pacote de produção](./pacote-de-producao.md).

## Passos

```bash
git clone https://github.com/mrjgodzilladev/sionixbot.git
cd sionixbot
git checkout feature/sionixbot-v2        # branch candidata (3.0.0 ainda sem release)
npm ci --ignore-scripts                  # instala também as ferramentas de dev
cp .env.example .env                     # edite com token/IDs da sua aplicação de TESTE
npm run doctor                           # confere ambiente (builda antes)
npm run commands:register -- --guild <ID> --app <ID>   # só com autorização p/ aquele servidor
npm start
```

## Desenvolvimento

```bash
npm run build          # compila src/ -> dist/
npm test               # suíte completa offline (sem token, sem rede)
npm run test:e2e       # Studio demo no navegador (dados sintéticos)
npm run qa:engine      # QA Engine offline (simulador + contratos locais)
npm run benchmark      # medições sintéticas de núcleo/SQLite
```

- Node suportado: 22.18+, 24.x ou 26.13.1+ (referência de desenvolvimento: 26.13.1).
- Testes usam apenas fixtures sintéticas e servidores loopback — nunca a API real do Discord.
- Antes de propor mudanças: veja [Contribuindo](../../CONTRIBUTING.md) e os [testes/QA](../desenvolvimento/testes-qa.md).

## Atualizar um clone

Se o clone é **anterior à remediação do histórico (out/2026)**, não use `git pull` cego: o histórico foi reescrito uma vez e o clone antigo diverge. Prefira um clone novo em pasta separada e copie `.env`/`data/` manualmente — procedimento completo no [guia de atualização](../atualizacao/guia-atualizacao.md).
