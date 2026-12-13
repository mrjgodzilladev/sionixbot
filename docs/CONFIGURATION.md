# Configuração (CONFIGURATION)

São dois lugares de configuração, com finalidades diferentes:

1. **O arquivo `.env`** (na pasta do bot) — informações do ambiente: token, IDs, recursos opcionais e onde ficam os dados. Você edita na mão, uma vez. Referência completa campo a campo: [./configuracao/referencia-env.md](./configuracao/referencia-env.md).
2. **A configuração por servidor** (salva no banco pelo bot) — módulos, canais e cargos de cada servidor, ajustados pelo `/setup` e `/config` dentro do Discord. Visão geral: [./configuracao.md](./configuracao.md) · primeiros passos: [./configuracao/primeiros-passos.md](./configuracao/primeiros-passos.md).

O essencial do `.env`:

```bash
DISCORD_TOKEN=seu_token_aqui_nao_compartilhe
DISCORD_APPLICATION_ID=id_da_aplicacao
GUILD_ID=id_do_servidor
ENABLE_PREFIX=0
ENABLE_GREETINGS=0
ENABLE_STUDIO=0
# DATA_DIR=/caminho/persistente/dos/dados
```

Regras que evitam os erros mais comuns:

- `ENABLE_PREFIX=1` só funciona com a intent de conteúdo de mensagens ligada no Portal do Discord — e vice-versa. O mesmo vale para boas-vindas (`ENABLE_GREETINGS=1` + intent de membros).
- `ENABLE_STUDIO=0` é o padrão seguro: o Studio real (login OAuth) ainda está em validação; ligue só após ler o manual ([./studio/manual.md](./studio/manual.md)).
- `DATA_DIR` vazio/ausente usa a pasta histórica `data/`. Nunca rode dois bots sobre a mesma pasta de dados.
- Mudou o `.env`? Desligue o bot (Ctrl+C) e ligue de novo — flags só valem na subida.
- Para conferir a instalação depois de configurar: `npm run doctor`.
