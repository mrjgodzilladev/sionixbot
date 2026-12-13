const { SlashCommandBuilder, PermissionFlagsBits, ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { base } = require('../../core/embed');
const config = require('../../core/config');

module.exports = {
    categoria: 'Config', exemplo: '/setup',
    data: new SlashCommandBuilder()
        .setName('setup')
        .setDescription('Abre o assistente de configuração do bot')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

    async execute({ client, interaction, isSlash }) {
        if (!isSlash || !interaction.guildId) return;
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
            return interaction.reply({ content: 'Você precisa de Gerenciar Servidor.', flags: 64 });
        }

        const cfg = config.forGuild(interaction.guildId);
        const channelState = (id, name) => ({
            name, inline: true,
            value: !id ? 'Pendente' : interaction.guild.channels.cache.has(id) ? `<#${id}>` : 'Canal indisponível',
        });
        const support = cfg.tickets.supportRoleId;
        const pendentes = [];
        if (!cfg.logs.channelId) pendentes.push('canal de logs');
        if (!cfg.welcome.channelId) pendentes.push('canal de boas-vindas');
        if (!cfg.sugestoes.channelId) pendentes.push('canal de sugestões');
        if (!support) pendentes.push('cargo de suporte de tickets');
        if (!cfg.tickets.categories?.length) pendentes.push('categorias de tickets');
        let intentsNota = 'verificação indisponível';
        try {
            const { GatewayIntentBits } = require('discord.js');
            const intents = client?.options?.intents;
            intentsNota = intents?.has(GatewayIntentBits.MessageContent)
                ? 'mensagens/prefixo ativos'
                : 'comandos por prefixo e avisos de AFK dependem de intent de conteúdo de mensagens (a maioria dos comandos funciona por barra mesmo sem ele)';
        } catch { /* mantém a nota genérica */ }
        const embed = base({
            titulo: '⚙️ Assistente de Configuração',
            descricao: 'Olá! Vou te ajudar a configurar o SionixBot.\nEscolha abaixo o que você quer configurar agora:',
            tipo: 'info',
            campos: [
                channelState(cfg.logs.channelId, 'Logs'),
                channelState(cfg.welcome.channelId, 'Boas-vindas'),
                channelState(cfg.sugestoes.channelId, 'Sugestões'),
                { name: 'Equipe de tickets', value: !support ? 'Pendente' : interaction.guild.roles.cache.has(support) ? `<@&${support}>` : 'Cargo indisponível' },
                { name: 'Módulos', value: `Atendimento: ${cfg.modules?.tickets === false ? 'desativado' : 'ativo'} · Sorteios: ${cfg.modules?.giveaway === false ? 'desativado' : 'ativo'} · Moderação de mensagens: ${cfg.modules?.automod === false ? 'desativado' : 'ativo'}`, inline: false },
                { name: 'Pendências', value: pendentes.length ? pendentes.join(' · ') : 'Nenhuma essencial detectada', inline: false },
                { name: 'Recursos do bot', value: intentsNota, inline: false },
            ],
        });

        const menu = new ActionRowBuilder().addComponents(
            new StringSelectMenuBuilder()
                .setCustomId('setup:menu')
                .setPlaceholder('Selecione uma opção...')
                .addOptions([
                    { label: 'Canal de Logs', value: 'logs', description: 'Configura o canal onde as ações de moderação serão registradas.', emoji: '📋' },
                    { label: 'Sistema de Tickets', value: 'tickets', description: 'Configura o cargo de suporte e as categorias.', emoji: '🎫' },
                    { label: 'Mensagem de Boas-Vindas', value: 'welcome', description: 'Configura o canal de boas-vindas.', emoji: '👋' },
                    { label: 'Sistema de Sugestões', value: 'sugestoes', description: 'Configura o canal de sugestões.', emoji: '💡' },
                    { label: 'Sorteios e Giveaways', value: 'giveaway', description: 'Saiba mais sobre como criar sorteios.', emoji: '🎉' },
                ])
        );

        return interaction.reply({ embeds: [embed], components: [menu], flags: 64 });
    }
};