# diagnosticar por sintoma

O catálogo completo de códigos está em [Erros operacionais](../erros-operacionais.md). Aqui, o caminho por sintoma — sempre comece pelo **Doctor** (`npm run doctor`) quando algo não sobe.

## Não instala

- `EBADENGINE`/aviso de versão → Node fora da faixa (22.18+, 24.x, 26.13.1+). Troque a versão; não contorne.
- `tsc: não encontrado` em `npm start` → você está no pacote errado ou sem build: pacote de produção não compila nada; código-fonte pede `npm ci` (com dev) + `npm run build`.
- `npm ci` interrompido → rode de novo (é idempotente).

## Não inicia

- `DISCORD_TOKEN deve ser configurado` (`SB-CONFIG-001`) → preencha o `.env` real (não o exemplo).
- Erro de porta do Studio → libere `STUDIO_PORT` ou troque a porta; o bind acontece **antes** do login, então derruba o boot inteiro.
- `SB-LOCK-001` → outra instância sobre estes dados (encerre-a corretamente; **não** apague o lock com ela rodando).
- `SB-LOCK-002` → lock corrompido/permissão/espaço: Doctor com tudo parado; só remova o arquivo de lock se tiver certeza de que nenhuma instância roda.
- `SB-DB-001/002` → banco corrompido/acima do limite/schema mais novo: restaure backup verificado (nunca force).

## Inicia, mas não conecta

- Token inválido/de outra aplicação, intents desencontradas (Portal × flags), ou rede do servidor sem saída para o Discord. O log de login é genérico de propósito — isole por eliminação: token no app certo? intents dos dois lados? egress liberado?
- `SB-RUNTIME-001` → Node fora da faixa, recusa antes de tudo.

## Conecta, mas comandos não aparecem / não respondem

- Não aparecem: faltou `commands:register` (ou guild/app divergentes do `.env`).
- Não respondem: módulo desligado no `/setup`, permissão sua ou do bot, hierarquia de cargos invertida — confira com `/config ver` e `/status`.

## Tickets indisponíveis

Cargo de suporte sem *Gerenciar Canais*, categoria errada no `/setup`, ou cargo do bot sem permissão no canal pai. Tutorial completo: [Tutoriais](../comandos/tutoriais.md).

## Studio indisponível

`ENABLE_STUDIO` desligado? Origem/redirect divergentes? Porta ocupada? OAuth real ainda é o caminho menos validado — a demo local (`npm run demo`) separa “o painel funciona” de “o login real funciona”.

## Banco ausente / volume sumiu

Doctor acusa não-localizado; o bot pode recusar pelo guarda (`SB-CONFIG-003`) se houver legado no padrão. Recupere o volume/backup **antes** de aceitar uma instalação “nova” vazia.

## Atualização falhou

Não troque só o código sobre banco novo/antigo: rollback é conjunto completo pelo backup pré-update ([guia de atualização](../atualizacao/guia-atualizacao.md)). Queda durante a migração do banco é transacional: subir de novo conclui.
