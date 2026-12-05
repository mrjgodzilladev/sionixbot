const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits, StringSelectMenuBuilder } = require('discord.js');
const { base, erro } = require('../../core/embed');
const config = require('../../core/config');
const db = require('../../core/database');
const { revalidarAcao } = require('../../core/permissions');
const { canCloseTicket } = require('../../core/authorization');
const closing = new Set();
const opening = new Set();

module.exports = {
    comandoPainel: {
        categoria: 'Config', exemplo: '/ticket-painel',
        data: new (require('discord.js').SlashCommandBuilder)().setName('ticket-painel').setDescription('Envia o painel de atendimento').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
        async execute({ interaction }) {
            if (!interaction.isChatInputCommand() || !interaction.guildId) return;
            await interaction.deferReply({ flags: 64 });
            if (!await revalidarAcao({ interaction }, 'ManageChannels', undefined, 'EmbedLinks')) return;
            const settings = config.forGuild(interaction.guildId).tickets;
            if (!settings.supportRoleId || !settings.categories.length) {
                return interaction.editReply({ content: 'Configure a equipe de suporte com /config setticket.' });
            }
            const embed = base({ titulo: '🎫 Central de Atendimento', descricao: 'Selecione abaixo o motivo do seu contato para abrir um ticket privado com a nossa equipe.' });
            const menu = new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder().setCustomId('ticket:menu').setPlaceholder('Escolha o tipo...').addOptions(settings.categories.map(cat => ({ label: cat, value: cat, emoji: '📩' })))
            );
            await interaction.channel.send({ embeds: [embed], components: [menu] });
            await interaction.editReply({ content: '✅ Painel de tickets enviado!' });
        }
    },
    abrirTicket: async (interaction) => {
        const guild = interaction.guild; const user = interaction.user; const categoria = interaction.values[0];

        if (!guild || interaction.guildId !== guild.id) return;
        const settings = config.forGuild(guild.id).tickets;
        const key = `${guild.id}:${user.id}`;
        await interaction.deferReply({ flags: 64 });
        if (!settings.supportRoleId || settings.supportRoleId === guild.id || !settings.categories.includes(categoria)) {
            return interaction.editReply({ content: 'Este tipo de ticket está indisponível.' });
        }
        if (opening.has(key)) return interaction.editReply({ content: 'Seu ticket está sendo aberto.' });
        opening.add(key);
        try {
            const existing = db.findOpenTicket(guild.id, user.id);
            if (existing) {
                const current = await guild.channels.fetch(existing.channel_id, { force: true }).catch(error => {
                    if (error.code === 10003) return null;
                    throw error;
                });
                if (current) return await interaction.editReply({ content: `Você já tem um ticket aberto em <#${existing.channel_id}>.` });
                db.closeTicket(guild.id, existing.channel_id, user.id, 'Canal confirmado como removido');
            }
            const [support, bot, parent] = await Promise.all([
                guild.roles.fetch(settings.supportRoleId, { force: true }),
                guild.members.fetchMe({ force: true }),
                settings.categoryId && guild.channels.fetch(settings.categoryId, { force: true }),
            ]);
            if (!bot.permissions.has([PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles])
                || (settings.categoryId && (parent?.guildId !== guild.id || parent.type !== ChannelType.GuildCategory))) {
                return await interaction.editReply({ content: 'Confira a categoria e minhas permissões de canais e cargos.' });
            }
            if (!support || support.managed) return await interaction.editReply({ content: 'Cargo de suporte inválido.' });
            const canal = await guild.channels.create({
                name: `ticket-${user.id}`, // ETAPA 3: Nome seguro
                type: ChannelType.GuildText,
                parent: parent?.id || null,
                permissionOverwrites: [
                    { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
                    { id: bot.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ManageChannels] },
                    { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
                    { id: settings.supportRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
                ],
            });

            try {
                db.createTicket(guild.id, canal.id, user.id, categoria);
            } catch (error) {
                await canal.delete('Falha no registro do ticket').catch(() => {});
                throw error;
            }
            const embedBoasVindas = base({ titulo: `🎫 Ticket: ${categoria}`, descricao: `Olá, ${user}! Sua solicitação foi aberta. A equipe de **${categoria}** já foi notificada.\n\n**Para fechar o ticket, clique no botão abaixo.**` });
            const botaoFechar = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('ticket:fechar').setLabel('Fechar Ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger));

            await canal.send({ allowedMentions: { parse: [], users: [user.id], roles: [] }, content: `${user} <@&${settings.supportRoleId}>`, embeds: [embedBoasVindas], components: [botaoFechar] });
            await interaction.editReply({ content: `✅ Ticket criado com sucesso em ${canal}!` });
        } catch (err) {
            await interaction.editReply({ content: '❌ Erro ao criar o ticket. Verifique minhas permissões.' });
        } finally {
            opening.delete(key);
        }
    },
    fecharTicket: async (interaction) => {
        const { guild, channel: originalChannel, user } = interaction;
        const deny = () => interaction.editReply({ content: 'Você não pode fechar este ticket.' });
        await interaction.deferReply({ flags: 64 });
        if (!guild || interaction.guildId !== guild.id || originalChannel?.guildId !== guild.id
            || originalChannel.id !== interaction.channelId || originalChannel.type !== ChannelType.GuildText
            || closing.has(originalChannel.id)) return deny();

        closing.add(originalChannel.id);
        try {
            await guild.roles.fetch();
            const [actor, bot, channel] = await Promise.all([
                guild.members.fetch({ user: user.id, force: true }),
                guild.members.fetchMe({ force: true }),
                guild.channels.fetch(originalChannel.id, { force: true }),
            ]);
            if (channel?.guildId !== guild.id || channel.type !== ChannelType.GuildText) return deny();
            const supportRole = config.forGuild(guild.id).tickets.supportRoleId;
            const ticket = db.getTicketByChannel(guild.id, channel.id);
            if (!canCloseTicket(ticket, {
                guildId: guild.id, channelId: channel.id, userId: actor.id,
                managesChannels: actor.permissionsIn(channel).has(PermissionFlagsBits.ManageChannels),
                supportMember: !!supportRole && supportRole !== guild.id && actor.roles.cache.has(supportRole),
                botManagesChannel: bot.permissionsIn(channel).has(PermissionFlagsBits.ManageChannels),
            })) return deny();

            await channel.delete('Fechado por solicitação autorizada');
            db.closeTicket(guild.id, channel.id, user.id, 'Fechado via botão');
            return await interaction.editReply({ content: 'Ticket fechado.' }).catch(() => {});
        } finally {
            closing.delete(originalChannel.id);
        }
    }
};
