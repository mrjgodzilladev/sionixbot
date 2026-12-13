const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { once } = require('node:events');
const { ChannelType, PermissionFlagsBits: P, GatewayIntentBits } = require('discord.js');
const { Database } = require('../dist/core/sqlite-adapter');
const { createStore, schemaVersion } = require('../dist/core/store');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-p4-'));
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

function loadCmd(path, mocks, freshPaths = []) {
    const cleanup = inject(mocks, freshPaths);
    fresh(path);
    const cmd = require(path);
    return { cmd, cleanup: () => { cleanup(); fresh(path); } };
}

const member = (id, over = {}) => ({
    id, user: { id, tag: `${id}#0001`, bot: false },
    guild: { id: 'guild', name: 'Guild' },
    permissions: { has: () => true },
    permissionsIn: () => ({ has: () => true }),
    roles: { highest: { position: 5, comparePositionTo: () => 1 }, cache: new Map() },
    ban: async () => {}, kick: async () => {}, timeout: async () => {}, send: async () => {},
    moderatable: true,
    ...over,
});

function fakeGuild(channel, actorId = '100000000000002001') {
    const guild = {
        id: 'guild', name: 'Guild', ownerId: 'owner',
        roles: { fetch: async () => new Map() },
        members: {
            fetch: async (arg) => member(typeof arg === 'string' ? arg : arg.user),
            fetchMe: async () => member('bot'),
            me: member('bot'),
        },
        channels: { fetch: async () => channel, cache: new Map() },
    };
    guild.members.me = member('bot');
    return guild;
}

test('V4-F3-01: guild admin does not see installation-global diagnostics; operator does', async () => {
    const db = createStore(':memory:');
    db.enqueueJob('job-global', 'other-guild', 'reminder', {}, 1);
    db.raw.prepare("UPDATE jobs SET status='failed' WHERE id='job-global'").run();
    db.raw.prepare("INSERT INTO giveaway_entries (giveaway_id,user_id) VALUES (9999,'x')").run();
    const settings = { prefix: '!', modules: {} };
    const { cmd, cleanup } = loadCmd('../dist/commands/util/status',
        { '../dist/core/database': db, '../dist/core/config': baseConfig(settings) },
        ['../dist/core/embed', '../dist/core/cooldown']);
    const client = {
        ws: { ping: 5 }, uptime: 1000, isReady: () => true,
        options: { intents: { has: (b) => b === GatewayIntentBits.GuildMessages } },
        user: { displayAvatarURL: () => '' },
    };
    const run = async (uid, admin) => {
        const replies = [];
        await cmd.execute({
            client, isSlash: true,
            interaction: {
                guildId: 'guild', user: { id: uid },
                memberPermissions: { has: () => admin },
                guild: { channels: { cache: new Map() } },
                reply: async (p) => { replies.push(p); },
            },
        });
        return JSON.stringify(replies[0].embeds[0].data);
    };
    try {
        delete process.env.STUDIO_OPERATOR_ID;
        const guildAdmin = await run('100000000000002101', true);
        assert.match(guildAdmin, /Módulos/, 'guild admin sees guild diagnostics');
        assert.doesNotMatch(guildAdmin, /\(global\)/, 'guild admin does NOT see installation-global diagnostics');
        assert.doesNotMatch(guildAdmin, /órfão/, 'global integrity pendency hidden from guild admin');
        process.env.STUDIO_OPERATOR_ID = '100000000000002102';
        const operator = await run('100000000000002102', true);
        assert.match(operator, /\(global\)/, 'explicit operator sees global diagnostics');
        assert.match(operator, /órfão/);
        const plain = await run('100000000000002103', false);
        assert.doesNotMatch(plain, /Módulos/, 'plain member sees neither guild nor global diagnostics');
    } finally {
        delete process.env.STUDIO_OPERATOR_ID;
        cleanup(); db.raw.close();
    }
});

test('V4-F3-02: unlock refuses to overwrite a manual permission change made after the lock', async () => {
    const db = createStore(':memory:');
    const { cmd, cleanup } = loadCmd('../dist/commands/mod/lock',
        { '../dist/core/database': db, '../dist/core/config': baseConfig({}) },
        ['../dist/core/embed', '../dist/core/cooldown', '../dist/core/permissions']);
    try {
        const allow = new Set();
        const deny = new Set();
        const edits = [];
        const channel = {
            id: 'chan-conflict', guildId: 'guild', type: ChannelType.GuildText,
            permissionOverwrites: {
                cache: new Map([['guild', { allow: { has: (b) => allow.has(b) }, deny: { has: (b) => deny.has(b) } }]]),
                fetch: async () => null,
                edit: async (id, value) => {
                    edits.push(value.SendMessages);
                    if (value.SendMessages === false) deny.add(P.SendMessages);
                    if (value.SendMessages === true) { deny.delete(P.SendMessages); allow.add(P.SendMessages); }
                    if (value.SendMessages === null) { deny.delete(P.SendMessages); allow.delete(P.SendMessages); }
                },
            },
        };
        const guild = fakeGuild(channel);
        channel.guild = guild;
        const replies = [];
        const mkMsg = (uid) => ({
            author: { id: uid }, guild, guildId: 'guild', channelId: 'chan-conflict', channel,
            reply: async (p) => { replies.push(p.embeds?.[0]?.data?.description || ''); },
        });
        await cmd.execute({ client: {}, message: mkMsg('100000000000002201'), args: [], isSlash: false });
        assert.deepEqual(edits, [false]);
        // Outro administrador mexe manualmente: remove o deny (neutraliza).
        deny.delete(P.SendMessages);
        await cmd.execute({ client: {}, message: mkMsg('100000000000002202'), args: ['unlock'], isSlash: false });
        assert.deepEqual(edits, [false], 'no overwrite edit on conflict');
        assert.match(replies.join('\n'), /mudou desde o travamento/);
        assert.equal(db.getLockState('guild', 'chan-conflict'), undefined, 'stale record cleared (no warning loop)');
        // Nova tentativa de unlock segue o caminho legado e funciona.
        await cmd.execute({ client: {}, message: mkMsg('100000000000002203'), args: ['unlock'], isSlash: false });
        assert.equal(edits[edits.length - 1], null, 'second unlock proceeds (legacy path)');
    } finally { cleanup(); db.raw.close(); }
});

test('V4-F3-08: /config setmodulo toggles modules without the Studio', async () => {
    const settings = { prefix: '!', modules: { tickets: true, giveaway: true, automod: true } };
    let updatedWith = null;
    const config = {
        ...baseConfig(settings),
        updateGuild: (id, fn) => { fn(settings); updatedWith = { ...settings.modules }; },
    };
    const channel = { id: 'chan', guildId: 'guild', type: ChannelType.GuildText };
    const guild = fakeGuild(channel);
    const { cmd, cleanup } = loadCmd('../dist/commands/config/config',
        { '../dist/core/config': config }, ['../dist/core/embed', '../dist/core/permissions']);
    try {
        const replies = [];
        const interaction = {
            guild, guildId: 'guild', channel, channelId: 'chan',
            user: { id: '100000000000002301' },
            memberPermissions: { has: () => true },
            options: {
                getSubcommand: () => 'setmodulo',
                getString: (n) => n === 'modulo' ? 'giveaway' : null,
                getBoolean: (n) => n === 'ativo' ? false : null,
            },
            deferReply: async () => {}, editReply: async (p) => { replies.push(p); },
        };
        await cmd.execute({ client: {}, interaction, isSlash: true });
        assert.equal(updatedWith.giveaway, false);
        assert.equal(updatedWith.tickets, true);
        assert.match(JSON.stringify(replies[replies.length - 1]), /Configuração salva/);
    } finally { cleanup(); }
});

test('embed happy path publishes after confirmation; non-HTTPS image is rejected', async () => {
    const sent = [];
    const channel = {
        id: 'chan', guildId: 'guild', type: ChannelType.GuildText,
        send: async (p) => { sent.push(p); return { id: 'm1' }; },
    };
    const guild = fakeGuild(channel);
    channel.guild = guild;
    const { cmd, cleanup } = loadCmd('../dist/commands/util/embed',
        { '../dist/core/config': { ...baseConfig({}), embedColor: '#102C30' } },
        ['../dist/core/embed', '../dist/core/cooldown', '../dist/core/confirm', '../dist/core/permissions']);
    const mkInteraction = (imagem, uid = '100000000000002401') => {
        const replies = [];
        const interaction = {
            guild, guildId: 'guild', channel, channelId: 'chan',
            user: { id: uid, tag: 'mod#0001' },
            memberPermissions: { has: () => true },
            deferred: false, replied: false,
            options: {
                getString: (n) => ({ titulo: 'Aviso', descricao: 'Texto sintético', cor: null, rodape: null, imagem })[n] ?? null,
            },
            deferReply: async function () { this.deferred = true; },
            reply: async (payload) => { replies.push(payload); return {}; },
            editReply: async (payload) => {
                replies.push(payload);
                const yes = payload.components?.[0]?.toJSON?.().components?.find(c => c.custom_id?.endsWith(':sim'))?.custom_id;
                return {
                    id: 'confirm-1', channelId: 'chan', edit: async () => {},
                    awaitMessageComponent: async () => ({
                        customId: yes || 'x:sim', user: { id: uid },
                        guildId: 'guild', channelId: 'chan', message: { id: 'confirm-1' }, update: async () => {},
                    }),
                };
            },
        };
        return { interaction, replies };
    };
    try {
        const ok = mkInteraction(null);
        await cmd.execute({ client: {}, interaction: ok.interaction, isSlash: true });
        assert.equal(sent.length, 1);
        assert.equal(sent[0].embeds[0].data.title, 'Aviso');
        const bad = mkInteraction('http://inseguro.example/x.png', '100000000000002402');
        await cmd.execute({ client: {}, interaction: bad.interaction, isSlash: true });
        assert.equal(sent.length, 1, 'insecure image never reaches publish');
        assert.match(JSON.stringify(bad.replies), /HTTPS/);
    } finally { cleanup(); }
});

test('ping and 8ball answer; nuke and snipe stay explicitly unavailable', async () => {
    const config = { ...baseConfig({}), forGuild: () => ({}) };
    const client = { ws: { ping: 42 }, isReady: () => true };
    {
        const { cmd, cleanup } = loadCmd('../dist/commands/util/ping', { '../dist/core/config': config }, ['../dist/core/embed', '../dist/core/cooldown']);
        try {
            const replies = [];
            await cmd.execute({
                client, isSlash: true,
                interaction: {
                    user: { id: '100000000000002501' }, deferred: false,
                    deferReply: async function () { this.deferred = true; },
            reply: async (payload) => { replies.push(payload); return {}; },
                    editReply: async (p) => { replies.push(p); },
                },
            });
            assert.match(JSON.stringify(replies[0].embeds[0].data), /42ms/);
        } finally { cleanup(); }
    }
    {
        const { cmd, cleanup } = loadCmd('../dist/commands/fun/8ball', { '../dist/core/config': config }, ['../dist/core/embed', '../dist/core/cooldown']);
        try {
            const replies = [];
            await cmd.execute({
                interaction: {
                    user: { id: '100000000000002502' },
                    options: { getString: () => 'Vou ficar rico?' },
                    reply: async (p) => { replies.push(p); },
                },
                isSlash: true,
            });
            assert.match(JSON.stringify(replies[0].embeds[0].data), /Bola Mágica/);
        } finally { cleanup(); }
    }
    for (const [path, needle] of [['../dist/commands/mod/nuke', /desabilitada/], ['../dist/commands/social/snipe', /desativada/]]) {
        const { cmd, cleanup } = loadCmd(path, { '../dist/core/config': config }, ['../dist/core/embed']);
        try {
            const replies = [];
            await cmd.execute({ interaction: { reply: async (p) => { replies.push(p); }, deferred: false, replied: false } });
            assert.match(JSON.stringify(replies), needle);
        } finally { cleanup(); }
    }
});

test('slowmode without effective permission never calls setRateLimitPerUser', async () => {
    let rateCalls = 0;
    const channel = {
        id: 'chan', guildId: 'guild', type: ChannelType.GuildText,
        setRateLimitPerUser: async () => { rateCalls++; },
    };
    const guild = fakeGuild(channel);
    guild.members.fetch = async ({ user }) => member(user, { permissionsIn: () => ({ has: () => false }) });
    const { cmd, cleanup } = loadCmd('../dist/commands/mod/slowmode', { '../dist/core/config': baseConfig({}) }, ['../dist/core/embed', '../dist/core/cooldown', '../dist/core/permissions']);
    try {
        const replies = [];
        await cmd.execute({
            client: {}, isSlash: true,
            interaction: {
                guild, guildId: 'guild', channel, channelId: 'chan',
                user: { id: '100000000000002601' },
                options: { getInteger: () => 10 },
                deferReply: async function () { this.deferred = true; }, editReply: async (p) => { replies.push(p); },
            },
        });
        assert.equal(rateCalls, 0);
        assert.match(JSON.stringify(replies), /permissões ou o alvo mudaram/);
    } finally { cleanup(); }
});

test('V4-F3-03: Studio keeps guilds isolated under delayed cross-guild responses', async (t) => {
    const { createStudio } = require('../dist/web/server');
    const { listen } = require('../dist/web/start');
    const net = require('node:net');
    const port = await new Promise(resolve => {
        const probe = net.createServer();
        probe.listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => resolve(p)); });
    });
    const origin = `http://127.0.0.1:${port}`;
    const store = createStore(':memory:');
    store.createTicket('100000000000003001', 'chan-a1', 'user-a', 'Suporte');
    store.createTicket('100000000000003002', 'chan-b1', 'user-b1', 'Suporte');
    store.createTicket('100000000000003002', 'chan-b2', 'user-b2', 'Suporte');
    store.createTicket('100000000000003002', 'chan-b3', 'user-b3', 'Suporte');
    const guildA = { id: '100000000000003001', name: 'Alpha', channels: [], categories: [], roles: [], permissions: { moderation: true, tickets: true, roles: true } };
    const guildB = { id: '100000000000003002', name: 'Beta', channels: [], categories: [], roles: [], permissions: { moderation: true, tickets: true, roles: true } };
    const access = {
        ready: () => true,
        guilds: () => [guildA, guildB],
        authorize: async (id) => {
            if (id === guildA.id) await new Promise(r => setTimeout(r, 90));
            return id === guildA.id ? guildA : id === guildB.id ? guildB : null;
        },
    };
    const stopHttp = await listen(createStudio({ origin, store, access, demo: { user: { id: '100000000000003099' } } }), port);
    try {
        const sessionRes = await fetch(`${origin}/api/session`);
        const cookie = sessionRes.headers.get('set-cookie').split(';')[0];
        const headers = { cookie };
        const [resA, resB] = await Promise.all([
            fetch(`${origin}/api/guilds/${guildA.id}/overview`, { headers }),
            fetch(`${origin}/api/guilds/${guildB.id}/overview`, { headers }),
        ]);
        const [bodyA, bodyB] = await Promise.all([resA.json(), resB.json()]);
        assert.equal(bodyA.tickets, 1, 'delayed guild A keeps its own counts');
        assert.equal(bodyB.tickets, 3, 'fast guild B keeps its own counts');
        const foreign = await fetch(`${origin}/api/guilds/100000000000003003/overview`, { headers });
        assert.equal(foreign.status, 404);
    } finally {
        await stopHttp();
        store.raw.close();
    }
});

test('V4-F3-05: migration 7 matrix — v6 upgrade, interrupted DDL rollback, records preserved', (t) => {
    const dir = fixture(t);
    const file = join(dir, 'mig7.db');
    let db = createStore(file);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion);
    db.setLockState('guild', 'chan-keep', 'false');
    db.raw.close();
    // Volta ao estado v6 (sem lock_state) e reabre: migração 7 recria a tabela.
    {
        const raw = new Database(file);
        raw.exec('DROP TABLE lock_state');
        raw.exec('PRAGMA user_version = 6');
        raw.close();
    }
    db = createStore(file);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion);
    assert.equal(db.getLockState('guild', 'chan-keep'), undefined, 'fresh table (fixture dropped it)');
    db.setLockState('guild', 'chan-keep', 'false');
    db.raw.close();
    db = createStore(file);
    assert.equal(db.getLockState('guild', 'chan-keep').previous, 'false', 'record survives reopen');
    db.raw.close();
    // Interrupção: índice com o nome da tabela impede o CREATE → rollback, versão fica 6.
    {
        const raw = new Database(file);
        raw.exec('DROP TABLE lock_state');
        raw.exec('CREATE INDEX lock_state ON guild_settings (guild_id)');
        raw.exec('PRAGMA user_version = 6');
        raw.close();
    }
    assert.throws(() => createStore(file));
    {
        const raw = new Database(file);
        assert.equal(raw.prepare('PRAGMA user_version').get().user_version, 6, 'version unchanged after failed migration');
        raw.exec('DROP INDEX lock_state');
        raw.close();
    }
    db = createStore(file);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion, 'migration completes after repair');
    db.raw.close();
});
