# Linux e VPS

O caminho mais direto: A versão descrita é a **candidata 3.0.0** (sem release pública ainda). mesma base dos ambientes de teste do projeto (Linux + Node LTS + disco persistente).

## Instalação (pacote de produção)

```bash
# usuário comum (sem root) — crie um só para o bot, ex.: sudo adduser sionixbot
mkdir sionixbot && tar xzf sionixbot-production.tar.gz -C sionixbot && cd sionixbot
npm ci --omit=dev --ignore-scripts
cp .env.example .env   # ajuste permissões: chmod 600 .env
npm run doctor
npm run commands:register -- --guild ID_DO_SERVIDOR --app ID_DA_APLICACAO   # uma vez, com o bot parado
npm start
```

## Rodando sempre (sem terminal aberto)

Use o gerenciador de serviços da distro (ex.: systemd) ou um supervisor da sua escolha, apontando para `node dist/index.js` dentro da pasta, com reinício automático. Pontos de atenção:

- **Um único processo** por `DATA_DIR` (a exclusividade recusa o segundo — `SB-LOCK-001` no log significa exatamente isso).
- Variáveis no arquivo `.env` da pasta (ou no serviço, fora do repositório).
- Logs do serviço são a saída do bot — nada de segredos neles por desenho (o logger redige padrões de token).
- Atualização: pare o serviço, backup, troque a pasta, `doctor`, suba (passo a passo no [guia de atualização](../atualizacao/guia-atualizacao.md)).

## Permissões

- A pasta de dados é criada `0700` e o banco apertado para `0600` no boot (POSIX).
- Não rode como root no dia a dia: um usuário dedicado limita o impacto de qualquer falha e é o modelo ensaiado nos containers (usuário `node`).

## Estados verificados

Linux x86_64 com Node 26 (e containers 22/24) é o ambiente de desenvolvimento/CI do projeto. VPS real de provedores específicos segue a mesma receita, mas cada provedor tem detalhes próprios — veja [Hospedagem](../hospedagem.md).
