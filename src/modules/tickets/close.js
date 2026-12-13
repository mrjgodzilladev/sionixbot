const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { canCloseTicket } = require('../../core/authorization');

const closing = new Set();

async function closeTicket({ store, getSettings, guild, channelId, userId, web = false }) {
    const key = `${guild.id}:${channelId}`;
    if (closing.has(key) || !store.getTicketByChannel(guild.id, channelId)) return false;
    closing.add(key);
    try {
        await guild.roles.fetch();
        const [actor, bot, channel] = await Promise.all([
            guild.members.fetch({ user: userId, force: true }),
            guild.members.fetchMe({ force: true }),
            guild.channels.fetch(channelId, { force: true }),
        ]);
        if (actor.id !== userId || channel?.guildId !== guild.id || channel.id !== channelId
            || channel.type !== ChannelType.GuildText || (web && !actor.permissions.has(P.ManageGuild))) return false;
        const supportRole = getSettings().supportRoleId;
        const ticket = store.getTicketByChannel(guild.id, channelId);
        const managesChannels = actor.permissionsIn(channel).has(P.ManageChannels);
        if (!canCloseTicket(ticket, {
            guildId: guild.id, channelId, userId,
            managesChannels,
            supportMember: !!supportRole && supportRole !== guild.id && actor.roles.cache.has(supportRole),
            // Fase 2 (V4-F1-04): Gerenciar Servidor sozinho não é acesso
            // irrestrito — administrador também precisa de Gerenciar Canais
            // efetivo neste canal (menor privilégio).
            administrator: actor.permissions.has(P.ManageGuild) && managesChannels,
            botManagesChannel: bot.permissionsIn(channel).has(P.ManageChannels),
        })) return false;
        await channel.delete('Fechado por solicitação autorizada');
        store.closeTicket(guild.id, channelId, userId, web ? 'Fechado via Studio' : 'Fechado via botão');
        return true;
    } finally {
        closing.delete(key);
    }
}

module.exports = { closeTicket };
