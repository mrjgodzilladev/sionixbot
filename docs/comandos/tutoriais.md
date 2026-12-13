# Tutoriais por objetivo

Cada tutorial: objetivo · pré-requisitos · passos · resultado esperado · erros frequentes · como corrigir. Cenários fictícios; nenhum comando aqui foi executado contra o Discord real nesta etapa.

## Preparar a comunidade (primeira vez)

1. Rode `/setup` e ligue só os módulos que vai usar.
2. Defina canal de logs e confira com `/config ver`.
3. Teste `/ping` e `/status` — se responderem, a base está de pé.
4. Faça o primeiro backup.

## Atendimento por tickets

1. Crie um cargo de suporte (ex.: *Equipe de Suporte*) e dê a ele *Gerenciar Canais*.
2. Em `/setup`, escolha esse cargo e a categoria onde os canais privados nascem.
3. Envie o painel: `/ticket-painel` no canal público desejado.
4. Teste abrindo um ticket com outra conta: canal privado criado, você (dono) e a equipe dentro.
5. Feche pelo botão do painel: quem pode fechar é **o dono do ticket ou a equipe de suporte** (cargo configurado + permissão) — nem todo moderador fecha ticket alheio.

Erros frequentes: bot sem *Gerenciar Canais* no canal pai (não cria o canal); categoria errada (painel envia para o lugar errado — reconfigure no `/setup`).

## Moderação com segurança

1. Dê os cargos de moderação **abaixo** do cargo do bot? Não — o cargo do bot precisa estar **acima** dos alvos que ele deve punir.
2. Comece por `/warn` (registra, não expulsa) e `/historico` para conferir.
3. Use `/timeout` antes de `/kick`/`/ban` quando o caso permitir gradação.
4. Nunca resolva “sem permissão” concedendo *Administrator* ao bot: ajuste a permissão específica do cargo/canal.

## Painel de cargos

1. Crie o cargo no Discord com as permissões exatas desejadas.
2. `/rolebutton` no canal do painel, escolhendo cargo e canal.
3. O conjunto de permissões é **aprovado e revalidado**: se alguém editar o cargo depois, o painel pode suspender até ser recriado — é proteção, não bug.
4. Teste com uma conta comum clicando no botão.

## Sorteios, enquetes, sugestões e lembretes

- **Sorteio:** `/giveaway` com prêmio, canal e duração. O fim é agendado e sobrevive a reinícios.
- **Enquete:** `/enquete` pergunta + opções; votos ficam no banco.
- **Sugestão:** `/sugestao` publica para votação da comunidade.
- **Lembrete:** `/lembrete` com tempo e texto — chega por DM. Para cancelar: `/cancelarlembrete`. Lembretes vencidos após uma migração podem chegar atrasados em rajada (documentado no guia de atualização).

## Módulos e diagnóstico

- `/config` muda o comportamento por servidor (efeito imediato, sem reiniciar).
- `/status` mostra saúde: banco, fila, pendências. Se algo aparecer como pendência, o próximo passo está no [catálogo de erros](../erros-operacionais.md) ou no [Doctor](../manutencao/doctor.md).
