const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ChannelType } = require('discord.js');
const { createStore } = require('../dist/core/store');

test('legacy modules load and tickets serialize requests using a fake Discord adapter', async () => {
    const db = createStore(':memory:');
    const modules = {
        '../dist/core/config': { embedColor: '#102C30', emoji: '🌀', forGuild: () => ({
            tickets: { supportRoleId: 'support', categories: ['Suporte'] },
        }) },
        '../dist/core/database': db,
    };
    for (const [name, exports] of Object.entries(modules)) require.cache[require.resolve(name)] = { exports };
    try {
        const { loadCommands } = require('../dist/core/loader');
        const client = {};
        loadCommands(client);
        for (const name of ['ban', 'kick', 'timeout', 'warn', 'tempban', 'ticket-painel', 'giveaway',
            'sugestao', 'enquete', 'lembrete', 'afk', 'rolebutton', 'setup', 'status']) {
            assert.ok(client.commands.has(name), name);
        }
        for (const command of client.commands.values()) assert.equal(command.data.toJSON().name, command.data.name);

        const { abrirTicket, fecharTicket } = require('../dist/modules/tickets');
        const replies = [];
        let created = 0;
        let deleted = 0;
        const permissions = { has: () => true };
        const bot = { id: 'bot', permissions, permissionsIn: () => permissions };
        const channel = {
            id: 'ticket', guildId: 'guild', type: ChannelType.GuildText,
            send: async () => {},
            delete: async () => { deleted++; },
        };
        const guild = {
            id: 'guild',
            roles: { fetch: async () => ({ id: 'support' }) },
            members: {
                fetchMe: async () => bot,
                fetch: async ({ user }) => ({ id: user, roles: { cache: new Map() }, permissions: { has: () => false }, permissionsIn: () => permissions }),
            },
            channels: {
                create: async () => { created++; return channel; },
                fetch: async () => channel,
            },
        };
        const { perform } = require('../dist/core/scheduler');
        let banReason = 'moderator later action';
        let unbans = 0;
        const scheduledGuild = {
            available: true,
            bans: { fetch: async () => ({ reason: banReason }) },
            members: { unban: async () => { unbans++; } },
        };
        const fakeClient = { guilds: { fetch: async () => scheduledGuild } };
        const payload = { userId: 'synthetic', banReason: 'SionixBot tempban synthetic' };
        assert.equal(await perform(fakeClient, { guild_id: 'guild', kind: 'tempban' }, payload), 'stale');
        assert.equal(unbans, 0);
        banReason = payload.banReason;
        assert.equal(await perform(fakeClient, { guild_id: 'guild', kind: 'tempban' }, payload), 'review_required');
        assert.equal(unbans, 0);

        const request = user => ({
            guild, guildId: guild.id, channel, channelId: channel.id, user: { id: user },
            values: ['Suporte'], deferReply: async () => {},
            editReply: async reply => { replies.push(reply.content); },
        });
        await Promise.all([abrirTicket(request('owner')), abrirTicket(request('owner'))]);
        assert.equal(created, 1);
        await fecharTicket(request('visitor'));
        assert.equal(deleted, 0);
        await Promise.all([fecharTicket(request('owner')), fecharTicket(request('owner'))]);
        assert.equal(deleted, 1);
        assert.equal(db.getTicketByChannel('guild', 'ticket').status, 'fechado');
        assert.equal(db.getTicketByChannel('other', 'ticket'), undefined);
        const { closeTicket } = require('../dist/modules/tickets/close');
        const webChannel = { ...channel, id: 'web-ticket' };
        db.createTicket('guild', webChannel.id, 'owner', 'Suporte');
        guild.channels.fetch = async () => webChannel;
        let manageGuild = false;
        guild.members.fetch = async ({ user }) => ({
            id: user, permissions: { has: () => manageGuild },
            roles: { cache: new Map() }, permissionsIn: () => permissions,
        });
        const web = { store: db, getSettings: () => ({ supportRoleId: 'support' }),
            guild, channelId: webChannel.id, userId: 'owner', web: true };
        assert.equal(await closeTicket(web), false);
        manageGuild = true;
        // Fase 1: política unificada — administrador (Gerenciar Servidor) também
        // pode encerrar; antes o Studio mostrava a ação e o backend rejeitava.
        assert.equal(await closeTicket({ ...web, userId: 'visitor' }), true);
        const webChannel2 = { ...channel, id: 'web-ticket-2' };
        db.createTicket('guild', webChannel2.id, 'owner', 'Suporte');
        guild.channels.fetch = async () => webChannel2;
        assert.equal(await closeTicket({ ...web, channelId: webChannel2.id }), true);
        assert.equal(db.getTicketByChannel('guild', webChannel2.id).close_reason, 'Fechado via Studio');
    } finally {
        for (const name of Object.keys(modules)) delete require.cache[require.resolve(name)];
        db.raw.close();
    }
});
