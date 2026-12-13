# COMMAND_MATRIX — comportamento esperado por comando (Fase 3)

Convenção: **Barra** = slash; **Prefixo** = texto (`settings.prefix`, padrão `!!!`).
“Cooldown” = espera curta entre usos pelo mesmo usuário (com aviso, desde a Fase 3).
Testes: `M` = `test/modules.test.js` (carga), `P1-*` = arquivos `test/phase1-*.test.js`,
`P2-*` = `test/phase2-*.test.js`, `P3` = `test/phase3-ux.test.js`, `A` = `test/authorization.test.js`,
`C` = `test/config.test.js`, `S` = `test/store.test.js`, `W` = `test/web.test.js` + Playwright.

## Configuração

| Comando | Finalidade | Permissões | Requisitos | Comportamento / resultado esperado | Teste |
| --- | --- | --- | --- | --- | --- |
| `/setup` | Assistente: estado atual, pendências, módulos e intents + menu guiado | Gerenciar Servidor | — | Barra, epêmera. Mostra canais/cargo com estado real, módulos, pendências essenciais e nota de intents. Não altera nada sozinho. | M (carga) |
| `/config ver` | Mostrar configuração do servidor | Gerenciar Servidor | — | Barra, epêmera. Prefixo, canais, suporte, categoria de tickets e módulos. | C |
| `/config setlogs/setwelcome/setsugestoes` | Definir canal do recurso | Gerenciar Servidor (revalidado) | Bot: ver/enviar embeds no canal | Falha honesta se o bot não puder enviar embeds ali. | C |
| `/config setprefix` | Prefixo de texto (1–3, sem espaços) | Gerenciar Servidor | — | Valida formato; salva com revisão otimista. | C |
| `/config setticket` | Cargo de suporte ± categoria | Gerenciar Servidor (revalidado) | Cargo não-@everyone, não gerenciado; categoria da guild | Salva suporte/categoria; ajuda o painel a funcionar. | C |
| `/ticket-painel` | Publicar painel de tickets | Gerenciar Canais (revalidado) | Suporte configurado, categorias; módulo tickets ativo | `modules.tickets=false` ⇒ recusa explicada. | P1-tickets |
| `rolebutton` (`/rolebutton`) | Painel de cargos por botão | Gerenciar Cargos (painel aprovado c/ permissões do cargo) | Registro no DB; revalidação por clique | Clique invalida painel se permissões do cargo mudarem. | A |

## Moderação

| Comando | Finalidade | Permissões | Requisitos | Comportamento / resultado esperado | Teste |
| --- | --- | --- | --- | --- | --- |
| `/ban` · `!ban` | Banir membro | Banir (ator+bot, hierarquia) | Confirmação; revalidação | Sucesso só após o ban; auditoria separada (outbox em falha). | P1-moderation |
| `/kick` · `!kick` | Expulsar | Expulsar (ator+bot, hierarquia) | Confirmação; revalidação | Idem ban. | M (carga) |
| `/timeout` · `!timeout` | Silenciar 1–40320 min | Castigar (ator+bot, moderatable) | — | Texto claro (“silenciado por N min”). | M |
| `/tempban` · `!tempban` | Banir por dias (revisão manual) | Banir (ator+bot, hierarquia) | Confirmação; fila com limite | Agenda revisão; falha do ban cancela o job (sem zumbi). | P1-moderation |
| `/softban` · `!softban` | Banir+desbanir (limpa mensagens) | Banir (ator+bot) | Recuperação persistente pré-agendada | Unban falho ⇒ pendência recuperável verificada; divergência ⇒ revisão manual. | P1-moderation, P2 |
| `/unban` · `!unban` | Desbanir por ID | Banir (revalidado) | Ban existente (10026 ⇒ “não está banido”) | Sucesso só após o unban. | M |
| `/warn` · `!warn` | Registrar aviso | Castigar (revalidado, sem cargo do bot) | Motivo | Grava aviso; contagem exibida; auditoria separada. | M |
| `/warns` | Listar avisos (10) | Castigar (revalidado); só barra | Prefixo ⇒ orientação p/ usar a barra | Epêmera. | M |
| `/unwarn` · `!unwarn` | Remover aviso por ID | Castigar (revalidado) | ID existente na guild | Auditoria unificada (Fase 2). | M |
| `/historico` | Ações recentes sobre usuário | Castigar (revalidado); só barra | — | Epêmera; prefixo orienta à barra. | M |
| `/clear` · `!clear` | Apagar 1–100 mensagens | Gerenciar Mensagens (ator+bot) | Confirmação; mensagens <14d (filtro) | Reporta a quantidade realmente apagada. | M |
| `/lock` · `!lock [unlock]` | Trancar/destrancar canal (@everyone) | Gerenciar Canais (ator) + Gerenciar Cargos (bot) | Lock preserva permissão anterior (migração 7) | Unlock **restaura** o estado anterior; sem registro, limpa (legado). | P3 |
| `/slowmode` · `!slowmode` | Modo lento 0–21600 s | Gerenciar Canais | — | 0 desativa. | M |
| `!nuke` | Recriação de canal | — | **Desabilitada de propósito** | Responde indisponível (sem remover funcionalidade). | M |
| `statsmod` | Estatísticas do moderador | (conforme implementação) | — | Leitura agregada da auditoria. | M |

## Sociais

| Comando | Finalidade | Permissões | Requisitos | Comportamento / resultado esperado | Teste |
| --- | --- | --- | --- | --- | --- |
| `/enquete` | Enquete de 2–5 opções (≤120 car.) | nenhuma específica (cooldown) | Botões (1 linha) | >5 opções ⇒ **rejeita explicando** (antes truncava em silêncio). | P3 |
| `/sugestao` | Enviar sugestão (+thread opcional) | nenhuma específica | Canal configurado válido | Erro claro se canal ausente/inválido; thread antes do registro (falha tolerada). | M |
| `/lembrete` · `!lembrete` | Lembrete por DM (≤30 dias) | nenhuma específica | Fila com limite | DM falha ⇒ job falha visível (não “entregue”). | S |
| `/cancelarlembrete` | Cancelar lembrete pendente | dono do lembrete (guild+user+id) | Job pendente | Não cancela lembrete alheio/de outra guild. | S |
| `/afk` · `!afk` | Status ausente (motivo ≤180) | nenhuma específica | Avisos por menção: intent de mensagens | Texto honesto sobre dependência de intent. | M |
| `/snipe` | Recuperar mensagem apagada | — | **Desabilitada de propósito** (privacidade) | Responde indisponível. | M |

## Utilidades e diversão

| Comando | Finalidade | Permissões | Requisitos | Comportamento / resultado esperado | Teste |
| --- | --- | --- | --- | --- | --- |
| `/status` | Diagnóstico operacional | Barra (epêmera); detalhes só p/ Gerenciar Servidor | — | Saúde derivada de sinais reais (gateway, banco, fila, integridade, intents, módulos) — nunca “tudo certo” incondicional. | P3 |
| `/help` | Ajuda por categoria/disponibilidade | nenhuma | Módulos ativos para listar | Não anuncia comandos de módulo desligado; exemplos com o prefixo real. | P3 |
| `/ping` · `!ping` | Latência | nenhuma | — | Resposta simples. | M |
| `/botinfo` · `!botinfo` | Info do bot | nenhuma | Versão real do `package.json` | Corrige versão fixa antiga (1.0.0). | M |
| `/serverinfo` · `!serverinfo` | Info do servidor | nenhuma | Contagens de cache rotuladas como parciais | Membros: total do Discord + bots “na memória local”. | M |
| `/userinfo` · `!userinfo` | Info de usuário | nenhuma | — | Leitura de cache/member. | M |
| `/avatar` · `!avatar` | Avatar | nenhuma | — | — | M |
| `/uptime` · `!uptime` | Tempo no ar | nenhuma | — | — | M |
| `/embed` | Mensagem formatada | (implementação) | — | Criação de embed pelo usuário autorizado. | M |
| `!8ball` `/8ball`, `!coinflip`, `!dado`, `!sorte` | Diversão | nenhuma (cooldown 2–3 s c/ aviso) | `/sorte`: pool = membros visíveis (cache), rotulado | Pool vazio ⇒ erro explicado (antes: silêncio). | M |
| `/giveaway criar` | Criar sorteio | Gerenciar Eventos (revalidado) | Módulo giveaway ativo; fila com limite | Módulo desligado ⇒ recusa explicada; falha de agendamento apaga a mensagem. | P1-giveaway |
| botões `giveaway:participar` | Participar | — | Módulo ativo; sorteio não encerrado | Duplo clique concorrente ⇒ uma inscrição. | P1-giveaway, P3 |
| botões `ticket:fechar` / menu `ticket:menu` | Fechar/abrir ticket | Política única (dono/suporte+MC/admin+MC) | Módulo tickets (abrir); canal/guild de origem | Duplicado ⇒ “já tem ticket aberto”; falha de envio ⇒ compensação. | P1-tickets, A, P2 |
| botões `enquete:`/`sugestao:` | Votar | — | Registro existente; índice válido | Componente inválido ⇒ “não encontrada”, sem mutação. | P3 |
