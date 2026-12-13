# Primeiros passos no Discord

Depois que o bot sobe, a configuração da sua comunidade acontece **dentro do Discord** — nada disso precisa de terminal.

## 1. Abra o assistente

Digite `/setup` num canal onde você tem permissão de administrar o servidor. O assistente mostra o estado atual de cada módulo e deixa você ligar/desligar e apontar canais/cargos.

## 2. Configure o essencial (nesta ordem)

1. **Canal de logs** (se quiser auditoria visível): a moderação grava no banco de qualquer forma; o canal é só a vitrine para a equipe.
2. **Tickets:** escolha o cargo de suporte (permissão *Gerenciar Canais*), a categoria onde os canais privados nascem e envie o painel com `/ticket-painel`. Teste abrindo um ticket seu.
3. **Moderação:** confirme quem pode usar `/ban`, `/timeout` etc. (permissões do Discord) — o bot respeita a hierarquia de cargos: ele só age sobre quem está **abaixo** do cargo dele.
4. **Módulos por guild:** prefixo, boas-vindas e demais interruptores são por servidor; o padrão global (intents) é do `.env`/Portal.

## 3. Confira o que vale

- `/config ver` — configuração atual deste servidor, em linguagem direta.
- `/status` — saúde operacional: banco, fila de tarefas, pendências. (Contagens globais de toda a instalação só aparecem para o operador configurado — proteção por desenho.)
- `/help` — o que cada comando faz, com o estado real dos módulos.

## 4. Erros frequentes de configuração

| Sintoma | Causa provável | Ação |
| --- | --- | --- |
| `/setup` responde sem permissão | Você não é administrador deste servidor | Peça a um admin ou ajuste seu cargo |
| Bot não cria canal de ticket | Cargo do bot sem *Gerenciar Canais* no canal/categoria pai ou hierarquia | Ajuste permissões do canal **e** posição do cargo do bot |
| Bot não pune alguém | Alvo acima do cargo do bot, ou você sem permissão | Mova o cargo do bot para cima; confira sua permissão |
| Boas-vindas não chegam | `ENABLE_GREETINGS` desligado ou intent desligada no Portal | Ligue os dois (flag + Portal) e reinicie |
| Painel antigo de cargos não responde | Painéis legados ficam suspensos de propósito | Recrie com `/rolebutton` revisando as permissões do cargo |

## 5. Feche o ciclo: backup

Com tudo configurado, faça o primeiro backup (guia de [backup e recuperação](../manutencao/backup-e-recuperacao.md)) e guarde fora da pasta do bot. Configuração boa sem backup é configuração a um apagamento de distância do zero.
