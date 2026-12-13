const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { createStore } = require('../dist/core/store');
const { canCloseTicket } = require('../dist/core/authorization');

// Inject fakes for config/database before loading the tickets module.
function loadTickets(db, settings) {
    const modules = {
        '../dist/core/config': { embedColor: '#102C30', emoji: '🌀', forGuild: () => settings },
        '../dist/core/database': db,
    };
    for (const [name, exports] of Object.entries(modules)) require.cache[require.resolve(name)] = { exports };
    delete require.cache[require.resolve('../dist/modules/tickets/index')];
    delete require.cache[require.resolve('../dist/modules/tickets/close')];
    const tickets = require('../dist/modules/tickets');
    const injected = () => {
        for (const name of Object.keys(modules)) delete require.cache[require.resolve(name)];
        delete require.cache[require.resolve('../dist/modules/tickets/index')];
        delete require.cache[require.resolve('../dist/modules/tickets/close')];
    };
    return { tickets, injected };
}

function makeGuild({ sendBehavior = 'ok', managesChannels = true, manageGuild = false } = {}) {
    const state = { created: [], sent: [], deletedChannels: 0 };
    const guild = {
        id: 'guild', ownerId: 'guild-owner',
        roles: { fetch: async () => ({ id: 'support', managed: false }) },
        members: {
            fetchMe: async () => ({ id: 'bot', permissions: { has: () => true }, permissionsIn: () => ({ has: () => true }) }),
            fetch: async ({ user }) => ({
                id: user,
                roles: { cache: new Map() },
                permissions: { has: () => manageGuild },
                permissionsIn: () => ({ has: () => managesChannels }),
            }),
        },
        channels: {
            create: async (opts) => {
                const channel = {
                    id: `chan-${state.created.length}`, guildId: 'guild', type: ChannelType.GuildText,
                    send: async (payload) => {
                        state.sent.push(payload);
                        if (sendBehavior === 'fail') throw Object.assign(new Error('Missing Access'), { code: 50001 });
                        return {};
                    },
                    delete: async () => { state.deletedChannels++; },
                };
                state.created.push(channel);
                return channel;
            },
            fetch: async (id) => state.created.find(c => c.id === id) || null,
        },
    };
    return { guild, state };
}

test('authorization matrix: owner, support+ManageChannels, or administrator only', () => {
    const ticket = { guild_id: 'guild', channel_id: 'channel', user_id: 'owner', status: 'aberto' };
    const base = { guildId: 'guild', channelId: 'channel', userId: 'owner', botManagesChannel: true, managesChannels: false, supportMember: false, administrator: false };
    assert.equal(canCloseTicket(ticket, base), true, 'owner');
    assert.equal(canCloseTicket(ticket, { ...base, userId: 'visitor' }), false, 'visitor');
    assert.equal(canCloseTicket(ticket, { ...base, userId: 'staff', supportMember: true, managesChannels: true }), true, 'support with ManageChannels');
    assert.equal(canCloseTicket(ticket, { ...base, userId: 'staff', supportMember: true }), false, 'support without ManageChannels');
    assert.equal(canCloseTicket(ticket, { ...base, userId: 'admin', administrator: true }), true, 'administrator (ManageGuild)');
    assert.equal(canCloseTicket(ticket, { ...base, userId: 'admin', administrator: false }), false, 'non-admin');
    assert.equal(canCloseTicket(ticket, { ...base, guildId: 'other' }), false, 'cross-guild isolation');
    assert.equal(canCloseTicket(ticket, { ...base, channelId: 'other' }), false, 'cross-channel isolation');
    assert.equal(canCloseTicket({ ...ticket, status: 'fechado' }, base), false, 'already closed');
});

test('open ticket notifies the support role (allowedMentions includes the role)', async () => {
    const db = createStore(':memory:');
    const settings = { modules: { tickets: true }, tickets: { supportRoleId: 'support', categories: ['Suporte'], categoryId: '' } };
    const { tickets, injected } = loadTickets(db, settings);
    try {
        const { guild, state } = makeGuild();
        const replies = [];
        await tickets.abrirTicket({
            guild, guildId: 'guild', user: { id: 'user1' }, values: ['Suporte'],
            deferReply: async () => {}, editReply: async r => { replies.push(r.content); },
        });
        assert.equal(state.created.length, 1);
        assert.equal(state.sent.length, 1);
        assert.deepEqual(state.sent[0].allowedMentions.roles, ['support'], 'support role must be mentionable');
        assert.deepEqual(state.sent[0].allowedMentions.users, ['user1']);
        assert.equal(db.findOpenTicket('guild', 'user1').status, 'aberto');
    } finally { injected(); db.raw.close(); }
});

test('disabled tickets module blocks opening but still allows closing an existing ticket', async () => {
    const db = createStore(':memory:');
    const settings = { modules: { tickets: false }, tickets: { supportRoleId: 'support', categories: ['Suporte'], categoryId: '' } };
    const { tickets, injected } = loadTickets(db, settings);
    try {
        const { guild, state } = makeGuild();
        const replies = [];
        await tickets.abrirTicket({
            guild, guildId: 'guild', user: { id: 'user2' }, values: ['Suporte'],
            deferReply: async () => {}, editReply: async r => { replies.push(r.content); },
        });
        assert.equal(state.created.length, 0, 'no channel created while module disabled');
        assert.match(replies.join('\n'), /desativado/i);

        // Existing ticket (created before disabling) can still be closed by its owner.
        db.createTicket('guild', 'pre-existing', 'user2', 'Suporte');
        guild.channels.fetch = async () => ({
            id: 'pre-existing', guildId: 'guild', type: ChannelType.GuildText,
            delete: async () => { state.deletedChannels++; },
        });
        const { closeTicket } = require('../dist/modules/tickets/close');
        assert.equal(await closeTicket({ store: db, getSettings: () => settings.tickets, guild, channelId: 'pre-existing', userId: 'user2' }), true,
            'closing remains possible while module disabled (recovery path)');
    } finally { injected(); db.raw.close(); }
});

test('failure sending the initial message compensates: channel removed and ticket not left open', async () => {
    const db = createStore(':memory:');
    const settings = { modules: { tickets: true }, tickets: { supportRoleId: 'support', categories: ['Suporte'], categoryId: '' } };
    const { tickets, injected } = loadTickets(db, settings);
    try {
        const { guild, state } = makeGuild({ sendBehavior: 'fail' });
        const replies = [];
        await tickets.abrirTicket({
            guild, guildId: 'guild', user: { id: 'user3' }, values: ['Suporte'],
            deferReply: async () => {}, editReply: async r => { replies.push(r.content); },
        });
        assert.equal(state.deletedChannels, 1, 'orphan channel removed on compensation');
        assert.equal(db.findOpenTicket('guild', 'user3'), undefined, 'no open ticket left behind');
        assert.match(replies.join('\n'), /erro/i);
    } finally { injected(); db.raw.close(); }
});

test('SQLite prevents two open tickets for the same user in a guild (survives restart guards)', () => {
    const db = createStore(':memory:');
    try {
        db.createTicket('guild', 'chan-a', 'user4', 'Suporte');
        assert.throws(() => db.createTicket('guild', 'chan-b', 'user4', 'Suporte'), /UNIQUE|constraint/i);
        db.createTicket('guild', 'chan-c', 'user5', 'Suporte');
        db.createTicket('other-guild', 'chan-d', 'user4', 'Suporte');
        // After closing, a new ticket is allowed again.
        db.closeTicket('guild', 'chan-a', 'user4', 'teste');
        db.createTicket('guild', 'chan-b', 'user4', 'Suporte');
    } finally { db.raw.close(); }
});

test('migration reconciles pre-existing duplicate open tickets keeping the oldest', async t => {
    const { mkdtempSync, rmSync } = require('node:fs');
    const { tmpdir } = require('node:os');
    const { join } = require('node:path');
    const { Database } = require('../dist/core/sqlite-adapter');
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-ticket-mig-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'dup.db');
    let db = createStore(file);
    db.raw.exec('DROP INDEX IF EXISTS tickets_one_open_per_user');
    db.raw.exec('DROP INDEX IF EXISTS stats_mod_op_id');
    try { db.raw.exec('ALTER TABLE stats_mod DROP COLUMN op_id'); } catch { /* versão anterior ao acréscimo */ }
    db.raw.exec('PRAGMA user_version = 4');
    db.createTicket('guild', 'oldest', 'user6', 'Suporte');
    db.createTicket('guild', 'newer', 'user6', 'Suporte');
    db.raw.close();
    // Reopen: migration 5 must dedupe (keep oldest open, close newer) and add the index.
    db = createStore(file);
    try {
        assert.equal(db.getTicketByChannel('guild', 'oldest').status, 'aberto');
        const newer = db.getTicketByChannel('guild', 'newer');
        assert.equal(newer.status, 'fechado');
        assert.match(newer.close_reason, /duplicado/i);
        assert.throws(() => db.createTicket('guild', 'third', 'user6', 'Suporte'), /UNIQUE|constraint/i);
    } finally { db.raw.close(); }
});

test('closeTicket enforces unified policy including cross-guild and everyone-role guards', async () => {
    const db = createStore(':memory:');
    try {
        const { closeTicket } = require('../dist/modules/tickets/close');
        db.createTicket('guild', 'chan-x', 'owner-x', 'Suporte');
        let deleted = 0;
        const member = (over) => ({
            roles: { cache: new Map([['support', true]]) },
            permissions: { has: () => false },
            permissionsIn: () => ({ has: () => true }),
            ...over,
        });
        const guild = {
            id: 'guild', ownerId: 'guild-owner',
            roles: { fetch: async () => new Map() },
            members: {
                fetchMe: async () => ({ id: 'bot', permissionsIn: () => ({ has: () => true }) }),
                fetch: async ({ user }) => ({ id: user, ...member() }),
            },
            channels: { fetch: async () => ({ id: 'chan-x', guildId: 'guild', type: ChannelType.GuildText, delete: async () => { deleted++; } }) },
        };
        // Support role configured as @everyone (guild.id) must not authorize anyone.
        assert.equal(await closeTicket({ store: db, getSettings: () => ({ supportRoleId: 'guild' }), guild, channelId: 'chan-x', userId: 'staff-x' }), false);
        // Valid support role + ManageChannels closes.
        assert.equal(await closeTicket({ store: db, getSettings: () => ({ supportRoleId: 'support' }), guild, channelId: 'chan-x', userId: 'staff-x' }), true);
        assert.equal(deleted, 1);
        // Cross-guild: ticket of another guild is invisible here.
        db.createTicket('guild', 'chan-y', 'owner-y', 'Suporte');
        guild.channels.fetch = async () => ({ id: 'chan-y', guildId: 'other-guild', type: ChannelType.GuildText, delete: async () => { deleted++; } });
        assert.equal(await closeTicket({ store: db, getSettings: () => ({ supportRoleId: 'support' }), guild, channelId: 'chan-y', userId: 'owner-y' }), false);
        assert.equal(deleted, 1);
    } finally { db.raw.close(); }
});
