# Community Operations Studio

Com Node 26.13.1 e npm 12.2.3, use `npm ci --ignore-scripts` e `npm run demo`. Abra `http://127.0.0.1:3840`. O menu Visão geral oferece o reset. A demo usa registros fictícios em memória, sem login ou conexão Discord.

Para operar uma comunidade real, prepare [OAuth](autenticacao.md), configure `ENABLE_STUDIO=1` e execute `npm start`. A página do Studio apresenta somente comunidades cujo acesso o servidor conseguiu verificar. Configure também `STUDIO_OPERATOR_ID` se um operador específico precisar ver métricas do processo. A opção fica vazia por padrão.

| Área | Disponibilidade inicial |
| --- | --- |
| Command Center | Identidade, módulos, gateway, contadores da fila, moderação e tickets. |
| Setup Studio | Prefixo, módulos, categorias de tickets, cargo de suporte e boas-vindas. Prévia e revisão contra sobrescrita. Idioma e retenção pendentes. |
| Moderação | Histórico, filtro por usuário e expirações de tempban. Revisão persistente e notas pendentes. |
| Tickets | Lista, categoria, status, paginação e encerramento com confirmação e autorização compartilhada com o bot. |
| Cargos | Painéis registrados e estado de aprovação. Ativação administrativa segue pela criação no Discord. |
| Automações | Fila, tentativas, resultados, filtro e cancelamento confirmado de lembrete pendente. |
| Engajamento | Consultas de sorteios, enquetes e sugestões. Os comandos existentes preservam os fluxos de lembretes e AFK. |
| Segurança | Estado de transcrições e tempban, referências indisponíveis e edição autorizada. |
| Observabilidade | Uptime, CPU acumulada, memória, versão e tamanho lógico do SQLite, latência local. |
| Dados | Backup e recuperação pela CLI offline. |

No CachyOS, execute os testes visuais com `CHROMIUM_BIN=/usr/bin/chromium npm run test:e2e`. Em Fish use `env CHROMIUM_BIN=/usr/bin/chromium npm run test:e2e`.
