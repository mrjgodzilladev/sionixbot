const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { closeTicket } = require('../modules/tickets/close');
const { readSettings } = require('../core/guild-settings');
const { evaluateGatewayHealth } = require('../core/gateway-health');

function discordAccess(client, appId, store) {
    return {
        ready: () => evaluateGatewayHealth(client).operational && client.application?.id === appId,
        guilds: () => client.guilds.cache.values(),
        async closeTicket(id, ticketId, userId) {
            const guild = client.guilds.cache.get(id);
            const ticket = store.getTicketById(id, ticketId);
            if (!this.ready() || !guild?.available || !ticket) return false;
            return closeTicket({
                store, guild, userId, channelId: ticket.channel_id, web: true,
                getSettings: () => readSettings(store, id).settings.tickets,
            });
        },
        async authorize(id, userId) {
            const guild = client.guilds.cache.get(id);
            if (!this.ready() || !guild?.available) return null;
            try {
                const [roles, channels] = await Promise.all([guild.roles.fetch(), guild.channels.fetch()]);
                const [member, bot] = await Promise.all([
                    guild.members.fetch({ user: userId, force: true }),
                    guild.members.fetchMe({ force: true }),
                ]);
                if (member.id !== userId || bot.id !== client.user.id || !member.permissions.has(P.ManageGuild)) return null;
                return {
                    id, name: guild.name,
                    channels: [...channels.values()].filter(channel => channel?.isTextBased() && !channel.isThread()
                        && channel.permissionsFor(member)?.has(P.ViewChannel)
                        && channel.permissionsFor(bot)?.has(P.ViewChannel))
                        .map(channel => ({ id: channel.id, name: channel.name })),
                    categories: [...channels.values()].filter(channel => channel?.type === ChannelType.GuildCategory
                        && channel.permissionsFor(member)?.has(P.ViewChannel)
                        && channel.permissionsFor(bot)?.has(P.ManageChannels))
                        .map(channel => ({ id: channel.id, name: channel.name })),
                    roles: [...roles.values()].filter(role => role.id !== id && !role.managed
                        && bot.roles.highest.comparePositionTo(role) > 0
                        && (guild.ownerId === userId || member.roles.highest.comparePositionTo(role) > 0))
                        .map(role => ({ id: role.id, name: role.name })),
                    permissions: { moderation: member.permissions.has(P.BanMembers),
                        admin: member.permissions.has(P.ManageGuild),
                        tickets: member.permissions.has(P.ManageChannels), roles: member.permissions.has(P.ManageRoles) },
                };
            } catch {
                return null;
            }
        },
    };
}

module.exports = { discordAccess };
