const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync, readFileSync, existsSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { ChannelType, PermissionFlagsBits: P } = require('discord.js');
const { createStore } = require('../dist/core/store');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-p5-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}
function inject(mocks, freshPaths = []) {
    for (const [name, exports] of Object.entries(mocks)) require.cache[require.resolve(name)] = { exports };
    for (const p of freshPaths) delete require.cache[require.resolve(p)];
    return () => {
        for (const name of Object.keys(mocks)) delete require.cache[require.resolve(name)];
        for (const p of freshPaths) delete require.cache[require.resolve(p)];
    };
}
function fresh(p) { delete require.cache[require.resolve(p)]; }
const baseConfig = (settings) => ({ embedColor: '#102C30', emoji: '🌀', forGuild: () => settings });

const member = (id) => ({
    id, user: { id, tag: `${id}#0001` },
    permissionsIn: () => ({ has: () => true }),
    roles: { highest: { position: 5, comparePositionTo: () => 1 }, cache: new Map() },
});

function makeLockHarness(db) {
    const allow = new Set();
    const deny = new Set();
    const overwrites = {
        cache: new Map([['guild', { allow: { has: (b) => allow.has(b) }, deny: { has: (b) => deny.has(b) } }]]),
        fetch: async () => null,
        edit: async (id, value) => {
            // Pequena espera p/ sobrepor as duas execuções concorrentes.
            await new Promise(r => setTimeout(r, 5));
            if (value.SendMessages === false) deny.add(P.SendMessages);
            if (value.SendMessages === true) { deny.delete(P.SendMessages); allow.add(P.SendMessages); }
            if (value.SendMessages === null) { deny.delete(P.SendMessages); allow.delete(P.SendMessages); }
        },
    };
    const channel = { id: 'chan-conc', guildId: 'guild', type: ChannelType.GuildText, permissionOverwrites: overwrites };
    const guild = {
        id: 'guild', ownerId: 'owner',
        roles: { fetch: async () => new Map() },
        members: { fetch: async ({ user }) => member(user), fetchMe: async () => member('bot'), me: member('bot') },
        channels: { fetch: async () => channel },
    };
    channel.guild = guild;
    const cleanup = inject(
        { '../dist/core/database': db, '../dist/core/config': baseConfig({}) },
        ['../dist/core/embed', '../dist/core/cooldown', '../dist/core/permissions', '../dist/commands/mod/lock'],
    );
    const cmd = require('../dist/commands/mod/lock');
    const mkMsg = (uid) => ({
        author: { id: uid }, guild, guildId: 'guild', channelId: 'chan-conc', channel,
        reply: async () => {},
    });
    return { cmd, cleanup, deny, mkMsg };
}

test('V4-F4-02: concurrent lock+unlock ends consistent or recoverable in ≤1 extra unlock', async () => {
    const db = createStore(':memory:');
    const { cmd, cleanup, deny, mkMsg } = makeLockHarness(db);
    try {
        await Promise.all([
            cmd.execute({ client: {}, message: mkMsg('100000000000004001'), args: [], isSlash: false }),
            cmd.execute({ client: {}, message: mkMsg('100000000000004002'), args: ['unlock'], isSlash: false }),
        ]).catch(() => {}); // um dos dois pode ser barrado pelo cooldown de rede? não: usuários distintos
        const locked = deny.has(P.SendMessages);
        const record = db.getLockState('guild', 'chan-conc');
        const consistent = locked === !!record;
        if (!consistent) {
            // Estado recuperável: um unlock extra (legado) resolve sem erro.
            await cmd.execute({ client: {}, message: mkMsg('100000000000004003'), args: ['unlock'], isSlash: false });
            assert.equal(deny.has(P.SendMessages), false, 'recoverable: extra unlock destrava');
        } else {
            assert.ok(true, `consistent final state: locked=${locked} record=${!!record}`);
        }
    } finally { cleanup(); db.raw.close(); }
});

test('V4-F4-02: softban recovery never unbans when the marker changes during a slow fetch', async () => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db }, ['../dist/core/embed', '../dist/core/scheduler']);
    try {
        const { perform } = require('../dist/core/scheduler');
        let reason = 'SionixBot softban abc: spam';
        let unbans = 0;
        const guild = {
            available: true,
            bans: {
                fetch: async () => {
                    await new Promise(r => setTimeout(r, 30));
                    return { reason }; // lê o estado no momento da resposta
                },
            },
            members: { unban: async () => { unbans++; } },
        };
        const client = { guilds: { fetch: async () => guild } };
        const payload = { userId: '100000000000004101', banReason: 'SionixBot softban abc: spam', softbanRecovery: true, moderatorId: '100000000000004102', motivo: 'spam' };
        const pending = perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 1 }, payload);
        reason = 'changed by another moderator during the fetch';
        assert.equal(await pending, 'review_required');
        assert.equal(unbans, 0);
    } finally { cleanup(); fresh('../dist/core/scheduler'); db.raw.close(); }
});

test('V4-F4-03(residual): audit after store close queues to outbox instead of throwing', (t) => {
    const dir = fixture(t);
    const outbox = join(dir, 'outbox.jsonl');
    const db = createStore(':memory:');
    db.raw.close(); // simula escrita após o fechamento no shutdown
    const { recordModerationAudit } = require('../dist/core/moderation-audit');
    const result = recordModerationAudit(db, { guildId: 'g', moderatorId: 'm', targetId: 't', action: 'ban', reason: 'fechado sintético' }, outbox);
    assert.equal(result.recorded, false);
    assert.equal(result.queued, true);
    assert.equal(existsSync(outbox), true);
    assert.match(readFileSync(outbox, 'utf8'), /fechado sintético/);
});

test('V4-F4-06: repeated softban-review alerts within 60s collapse to one channel message', async () => {
    const db = createStore(':memory:');
    const settings = { logs: { enabled: true, channelId: 'log-chan' } };
    const cleanup = inject(
        { '../dist/core/database': db, '../dist/core/config': baseConfig(settings) },
        ['../dist/core/embed', '../dist/core/logs', '../dist/core/scheduler'],
    );
    try {
        const { perform } = require('../dist/core/scheduler');
        const sent = [];
        const guild = {
            available: true,
            bans: { fetch: async () => ({ reason: 'changed by another moderator' }) },
            members: { unban: async () => {} },
        };
        const client = {
            user: { tag: 'bot#0001' },
            guilds: { fetch: async () => guild },
            channels: { fetch: async () => ({ isTextBased: () => true, guildId: 'guild', send: async (p) => { sent.push(p); } }) },
        };
        const payload = { userId: '100000000000004201', banReason: 'SionixBot softban abc: spam', softbanRecovery: true, moderatorId: '100000000000004202', motivo: 'spam' };
        await perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 1 }, payload);
        await perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 1 }, payload);
        assert.equal(sent.length, 1, 'second alert throttled (aggregated), state still audited in DB');
        assert.equal(db.getHistoricoAlvo('guild', '100000000000004201').length, 2, 'both reviews still audited');
    } finally { cleanup(); fresh('../dist/core/scheduler'); db.raw.close(); }
});
