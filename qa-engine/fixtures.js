'use strict';

const { ChannelType } = require('discord.js');
const { Simulator } = require('./simulator');

// Mundo determinístico de duas guilds com adaptadores no formato que o
// código do produto consome (guild.members.fetch, channels.fetch, bans…).
function attachProductFetchers(guild, botMember) {
    guild.members.me = botMember;
    guild.bans = new Map();
    guild.roles.fetch = async (id) => (id ? guild.roles.get(id) : guild.roles);
    guild.members.fetch = async (arg) => {
        const userId = typeof arg === 'string' ? arg : arg.user;
        const member = guild.members.get(userId);
        if (!member) throw Object.assign(new Error('Unknown Member'), { code: 10013 });
        return member;
    };
    guild.members.fetchMe = async () => botMember;
    guild.channels.fetch = async (id) => {
        const channel = guild.channels.get(id);
        if (!channel || channel.deleted) throw Object.assign(new Error('Unknown Channel'), { code: 10003 });
        return channel;
    };
    guild.bansFetch = async () => guild.bans;
    guild.bans.fetch = async ({ user }) => {
        const ban = guild.bans.get(user);
        if (!ban) throw Object.assign(new Error('Unknown Ban'), { code: 10026 });
        return ban;
    };
    guild.members.unban = async (userId) => {
        await guild.sim.gate(`${guild.id}.unban`);
        if (!guild.bans.delete(userId)) throw Object.assign(new Error('Unknown Ban'), { code: 10026 });
    };
    return guild;
}

function buildGuild(sim, { name, botId, withBotRole = true }) {
    const guild = sim.createGuild({ name, ownerId: null });
    guild.ownerId = guild.addMember({ username: 'owner' }).id;

    guild.everyoneRole.permissions.add('ViewChannel', 'SendMessages', 'ReadMessageHistory');
    const botRole = guild.addRole({
        name: 'SionixBot QA', position: 10,
        permissions: ['ViewChannel', 'SendMessages', 'EmbedLinks', 'ReadMessageHistory', 'ManageMessages', 'ManageChannels', 'ManageRoles', 'BanMembers', 'KickMembers', 'ModerateMembers', 'ManageEvents'],
    });
    const adminRole = guild.addRole({ name: 'Administração de teste', position: 9, permissions: ['ManageGuild', 'ManageChannels', 'ManageRoles'] });
    const modRole = guild.addRole({ name: 'Moderação de teste', position: 5, permissions: ['BanMembers', 'KickMembers', 'ModerateMembers', 'ManageMessages'] });
    const supportRole = guild.addRole({ name: 'Suporte de teste', position: 4, permissions: ['ManageChannels'] });
    const assignableRole = guild.addRole({ name: 'Cargo atribuível', position: 2 });
    const protectedRole = guild.addRole({ name: 'Cargo protegido', position: 11 });

    const bot = guild.addMember({ id: botId, username: 'SionixBot QA', bot: true, roles: [botRole.id] });
    const members = {
        owner: guild.members.get(guild.ownerId),
        bot,
        admin: guild.addMember({ username: 'admin', roles: [adminRole.id] }),
        moderator: guild.addMember({ username: 'moderator', roles: [modRole.id] }),
        support: guild.addMember({ username: 'support', roles: [supportRole.id] }),
        member: guild.addMember({ username: 'member' }),
        target: guild.addMember({ username: 'target' }),
        protectedMember: guild.addMember({ username: 'protected', roles: [protectedRole.id] }),
    };
    guild.ownerId = members.owner.id;

    const channels = {
        config: guild.addChannel({ name: 'config' }),
        painel: guild.addChannel({ name: 'painel-tickets' }),
        logs: guild.addChannel({ name: 'logs-mod' }),
        moderation: guild.addChannel({ name: 'moderação' }),
        giveaways: guild.addChannel({ name: 'sorteios' }),
        suggestions: guild.addChannel({ name: 'sugestões' }),
        welcome: guild.addChannel({ name: 'boas-vindas' }),
        failures: guild.addChannel({ name: 'testes-de-falha' }),
    };

    attachProductFetchers(guild, bot);
    return { guild, roles: { botRole, adminRole, modRole, supportRole, assignableRole, protectedRole }, members, channels };
}

function buildTwoGuildWorld(simOptions = {}) {
    const sim = new Simulator(simOptions);
    const botId = sim.ids.next();
    sim.botId = botId;
    const a = buildGuild(sim, { name: 'SionixBot QA — Guild A', botId });
    const b = buildGuild(sim, { name: 'SionixBot QA — Guild B', botId });
    return { sim, guildA: a, guildB: b, botId };
}

module.exports = { buildTwoGuildWorld, buildGuild, attachProductFetchers, ChannelType };
