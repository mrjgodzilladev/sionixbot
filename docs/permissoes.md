# Permissões e intents

| Módulo | Intents | Permissões do bot |
| --- | --- | --- |
| Slash e botões | Guilds | Ver Canal, Enviar Mensagens e Inserir Links nos canais usados |
| Prefixo, filtros de conteúdo e AFK por menção | GuildMessages e MessageContent | Ler mensagens. Gerenciar Mensagens apenas se ativar remoção de conteúdo |
| Boas-vindas e despedidas | GuildMembers | Ver Canal, Enviar Mensagens e Inserir Links no canal configurado |
| Ban, tempban, softban e unban | Guilds | Banir Membros e hierarquia suficiente |
| Kick e timeout | Guilds | Expulsar Membros ou Moderar Membros, conforme ação |
| Limpeza, lock e modo lento | Guilds | Gerenciar Mensagens ou Gerenciar Canais. Lock também exige Gerenciar Cargos para a sobreposição |
| Painel de cargos | Guilds | Gerenciar Cargos e cargo do bot acima do cargo distribuído |
| Tickets | Guilds | Gerenciar Canais, Gerenciar Cargos e acesso ao canal privado |
| Sorteios e enquetes | Guilds | Enviar Mensagens, Inserir Links e Ler Histórico para atualização do sorteio |
| Lembretes | Guilds | DM permitida nas configurações do destinatário |

O dono do ticket pode fechar seu próprio atendimento. A equipe precisa do cargo configurado e de Gerenciar Canais no ticket. O bot confere o registro do servidor e canal antes de excluir o canal. O bot não exige Administrador.

Botões de cargos publicados antes da V1 precisam ser recriados. A criação exige Gerenciar Cargos. A distribuição permite apenas permissões comuns de participação, inclusive na análise de permissões específicas de canais.

[Portal de desenvolvedores Discord](https://discord.com/developers/docs) · [Referência discord.js](https://discord.js.org/)

O Studio exige Gerenciar Servidor e participação atual na guild. A edição do Setup também exige Gerenciar Canais e Cargos. Consulte as regras de autenticação em [autenticacao.md](autenticacao.md). Os painéis de cargos legados precisam ser recriados. Sobrescritas de visibilidade para o cargo autoatribuível são rejeitadas e mudanças nas permissões aprovadas suspendem o painel quando usado.
