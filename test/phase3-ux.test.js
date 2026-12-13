const assert = require('node:assert/strict');
const { test } = require('node:test');
const { ChannelType, PermissionFlagsBits: P, GatewayIntentBits } = require('discord.js');
const { mkdtempSync, rmSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { createJobRunner } = require('../dist/core/job-runner');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-p3-'));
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
function fresh(path) { delete require.cache[require.resolve(path)]; }
const baseConfig = (settings) => ({ embedColor: '#102C30', emoji: '🌀', forGuild: () => settings });

function loadHandler(db, settings) {
    const cleanup = inject(
        { '../dist/core/database': db, '../dist/core/config': baseConfig(settings) },
        ['../dist/core/embed', '../dist/events/interactionCreate'],
    );
    const handler = require('../dist/events/interactionCreate');
    return { handler, cleanup: () => { cleanup(); fresh('../dist/events/interactionCreate'); } };
}

const interactionBase = (over = {}) => ({
    guildId: 'guild', channelId: 'chan', user: { id: 'user-1' },
    isChatInputCommand: () => false, isStringSelectMenu: () => false, isButton: () => false,
    ...over,
});

test('interaction handler: unknown slash command is a silent no-op', async () => {
    const db = { getGiveawayByMessage: () => null };
    const { handler, cleanup } = loadHandler(db, { modules: {} });
    try {
        let replies = 0;
        await handler.execute(interactionBase({
            isChatInputCommand: () => true, commandName: 'inexistente',
            reply: async () => { replies++; },
        }), { commands: new Map() });
        assert.equal(replies, 0);
    } finally { cleanup(); }
});

test('interaction handler: failing command gets a truthful error reply; failing reply is swallowed', async () => {
    const db = {};
    const { handler, cleanup } = loadHandler(db, { modules: {} });
    try {
        const commands = new Map([['boom', { execute: async () => { throw new Error('kaboom (synthetic)'); } }]]);
        const replies = [];
        await handler.execute(interactionBase({
            isChatInputCommand: () => true, commandName: 'boom',
            reply: async (p) => { replies.push(p); },
            followUp: async (p) => { replies.push(p); },
        }), { commands });
        assert.match(replies[0].embeds[0].data.description, /Erro ao executar/);
        await handler.execute(interactionBase({
            isChatInputCommand: () => true, commandName: 'boom',
            reply: async () => { throw new Error('Unknown interaction'); },
        }), { commands }); // não deve lançar
    } finally { cleanup(); }
});

test('interaction handler: ended giveaway and invalid poll/suggestion components never mutate', async () => {
    let entries = 0;
    let votes = 0;
    const db = {
        getGiveawayByMessage: () => ({ id: 1, ended: 1, ends_at: Date.now() + 60000 }),
        hasEntry: () => false,
        enterGiveaway: () => { entries++; return { changes: 1 }; },
        getPollByMessage: () => ({ id: 5, options: JSON.stringify(['A', 'B']) }),
        votePoll: () => { votes++; },
        getPollResults: () => [],
        getSuggestionByMessage: () => null,
    };
    const { handler, cleanup } = loadHandler(db, { modules: {} });
    try {
        const replies = [];
        const mk = (over) => interactionBase({
            message: { id: 'msg-1', author: { id: 'bot' } },
            reply: async (r) => { replies.push(r.content); },
            ...over,
        });
        await handler.execute(mk({ isButton: () => true, customId: 'giveaway:participar' }), {});
        await handler.execute(mk({ isButton: () => true, customId: 'enquete:9' }), {});
        await handler.execute(mk({ isButton: () => true, customId: 'sugestao:up' }), {});
        assert.equal(entries, 0);
        assert.equal(votes, 0);
        assert.deepEqual(replies, ['Sorteio encerrado.', 'Enquete não encontrada.', 'Sugestão não encontrada.']);
    } finally { cleanup(); }
});

test('interaction handler: concurrent giveaway entries from the same user record once', async () => {
    const seen = new Set();
    const db = {
        getGiveawayByMessage: () => ({ id: 3, ended: 0, ends_at: Date.now() + 60000 }),
        hasEntry: (g, u) => seen.has(u),
        enterGiveaway: (g, u) => { if (seen.has(u)) return { changes: 0 }; seen.add(u); return { changes: 1 }; },
    };
    const { handler, cleanup } = loadHandler(db, { modules: {} });
    try {
        const mk = () => interactionBase({
            isButton: () => true, customId: 'giveaway:participar',
            message: { id: 'msg-1' },
            reply: async () => {},
        });
        await Promise.all([handler.execute(mk(), {}), handler.execute(mk(), {})]);
        assert.equal(seen.size, 1);
    } finally { cleanup(); }
});

test('interaction handler: setup menu without ManageGuild is refused', async () => {
    const { handler, cleanup } = loadHandler({}, { modules: {} });
    try {
        const replies = [];
        await handler.execute(interactionBase({
            isStringSelectMenu: () => true, customId: 'setup:menu', values: ['logs'],
            memberPermissions: { has: () => false },
            reply: async (r) => { replies.push(r.content); },
        }), {});
        assert.match(replies[0], /Gerenciar Servidor/);
    } finally { cleanup(); }
});

test('runner onFailed fires exactly once on permanent failure and not on success', async () => {
    const db = createStore(':memory:');
    try {
        const calls = [];
        db.enqueueJob('job-fail', 'guild', 'reminder', {}, 1);
        const failing = createJobRunner({
            store: db, now: () => 10,
            perform: async () => { throw Object.assign(new Error('nope'), { status: 403 }); },
            onFailed: (job, outcome) => calls.push([job.id, outcome]),
        });
        await failing.tick();
        assert.deepEqual(calls, [['job-fail', 'permanent_error']]);
        db.enqueueJob('job-ok', 'guild', 'reminder', {}, 1);
        const ok = createJobRunner({
            store: db, now: () => 10, perform: async () => {},
            onFailed: (job) => calls.push([job.id, 'unexpected']),
        });
        await ok.tick();
        assert.equal(calls.length, 1);
    } finally { db.raw.close(); }
});

test('softban marker divergence alerts moderation through the log channel', async () => {
    const db = createStore(':memory:');
    const settings = { logs: { enabled: true, channelId: 'log-chan' }, modules: {} };
    const cleanup = inject(
        { '../dist/core/database': db, '../dist/core/config': baseConfig(settings) },
        ['../dist/core/embed', '../dist/core/logs', '../dist/core/scheduler'],
    );
    try {
        const { perform } = require('../dist/core/scheduler');
        const sent = [];
        const logChannel = { isTextBased: () => true, guildId: 'guild', send: async (p) => { sent.push(p); } };
        const guild = {
            available: true,
            bans: { fetch: async () => ({ reason: 'changed by another moderator' }) },
            members: { unban: async () => { throw new Error('must not unban'); } },
        };
        const client = {
            user: { tag: 'bot#0001' },
            guilds: { fetch: async () => guild },
            channels: { fetch: async (id) => id === 'log-chan' ? logChannel : null },
        };
        const payload = { userId: '100000000000001201', banReason: 'SionixBot softban abc: spam', softbanRecovery: true, moderatorId: '100000000000001202', motivo: 'spam' };
        assert.equal(await perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 1 }, payload), 'review_required');
        assert.equal(sent.length, 1);
        assert.match(sent[0].embeds[0].data.title, /Softban: revisão manual/);
    } finally { cleanup(); fresh('../dist/core/scheduler'); db.raw.close(); }
});

test('outbox/audit minimizes reasons: truncation and secret redaction in db and file', (t) => {
    const dir = fixture(t);
    const outbox = join(dir, 'outbox.jsonl');
    const { recordModerationAudit } = require('../dist/core/moderation-audit');
    const longReason = 'AAAAAAAAAAAAAAAAAAAAAAAA.BBBBBB.CCCCCCCCCCCCCCCCCCCCCCCCCCCCC ' + 'x'.repeat(600);
    const failing = { registrarAcao: () => { throw new Error('synthetic down'); } };
    recordModerationAudit(failing, { guildId: 'g', moderatorId: 'm', targetId: 't', action: 'ban', reason: longReason }, outbox);
    const line = JSON.parse(readFileSync(outbox, 'utf8').trim());
    assert.ok(line.reason.length <= 500);
    assert.doesNotMatch(line.reason, /AAAAAAAAAAAAAAAAAAAAAAAA\.BBBBBB/);
    assert.match(line.reason, /REDACTED/);
    const db = createStore(':memory:');
    try {
        recordModerationAudit(db, { guildId: 'g', moderatorId: 'm', targetId: 't2', action: 'warn', reason: longReason }, outbox);
        const row = db.getHistoricoAlvo('g', 't2')[0];
        assert.ok(row.motivo.length <= 500);
        assert.doesNotMatch(row.motivo, /AAAAAAAAAAAAAAAAAAAAAAAA\.BBBBBB/);
    } finally { db.raw.close(); }
});

function loadCommand(path, mocks, freshPaths = []) {
    const cleanup = inject(mocks, freshPaths);
    fresh(path);
    const cmd = require(path);
    return { cmd, cleanup: () => { cleanup(); fresh(path); } };
}

test('enquete rejects more than five options explicitly without creating anything', async () => {
    let created = 0;
    const db = { createPoll: () => { created++; } };
    const { cmd, cleanup } = loadCommand('../dist/commands/social/enquete', { '../dist/core/database': db }, ['../dist/core/embed', '../dist/core/cooldown']);
    try {
        const replies = [];
        await cmd.execute({
            interaction: {
                guildId: 'guild', user: { id: '100000000000001301' },
                options: {
                    getString: (n) => n === 'pergunta' ? 'Pergunta?' : 'A, B, C, D, E, F',
                },
                reply: async (p) => { replies.push(p); },
            },
            isSlash: true,
        });
        assert.equal(created, 0);
        assert.match(replies[0].embeds[0].data.description, /máximo é 5/);
    } finally { cleanup(); }
});

test('help hides commands from disabled modules and uses the real prefix in examples', async () => {
    const settings = { prefix: '!!!', modules: { tickets: true, giveaway: false, automod: true } };
    const config = { ...baseConfig(settings), forGuild: () => settings };
    const { cmd, cleanup } = loadCommand('../dist/commands/util/help', { '../dist/core/config': config }, ['../dist/core/embed', '../dist/core/cooldown']);
    try {
        const stub = (name) => ({ data: { name, description: `desc ${name}` }, categoria: 'X', exemplo: `!${name}` });
        const commands = new Map([['ping', stub('ping')], ['giveaway', stub('giveaway')]]);
        const replies = [];
        const interaction = {
            guildId: 'guild', user: { id: '100000000000001401' },
            options: { getString: () => null },
            reply: async (p) => { replies.push(p); },
            deferred: false, replied: false,
        };
        await cmd.execute({ client: { commands }, interaction, isSlash: true });
        const text = JSON.stringify(replies[0].embeds[0].data);
        assert.doesNotMatch(text, /giveaway/, 'disabled-module command not advertised');
        assert.match(text, /ping/);
        assert.match(text, /!!!/, 'real prefix shown');
        interaction.options.getString = () => 'giveaway';
        interaction.user = { id: '100000000000001402' };
        const replies2 = [];
        interaction.reply = async (p) => { replies2.push(p); };
        await cmd.execute({ client: { commands }, interaction, isSlash: true });
        assert.match(replies2[0].content, /desativado/);
        interaction.options.getString = () => 'ping';
        interaction.user = { id: '100000000000001403' };
        const replies3 = [];
        interaction.reply = async (p) => { replies3.push(p); };
        await cmd.execute({ client: { commands }, interaction, isSlash: true });
        assert.match(JSON.stringify(replies3[0].embeds[0].data), /!!!ping/, 'example uses the real prefix');
    } finally { cleanup(); }
});


test('lock preserves a pre-existing @everyone restriction and prefix unlock works', async () => {
    const db = createStore(':memory:');
    const config = { ...baseConfig({}), forGuild: () => ({}) };
    const { cmd, cleanup } = loadCommand('../dist/commands/mod/lock', { '../dist/core/database': db, '../dist/core/config': config }, ['../dist/core/embed', '../dist/core/cooldown', '../dist/core/permissions']);
    try {
        const allow = new Set();
        const deny = new Set([P.SendMessages]); // restrição pré-existente do @everyone
        const edits = [];
        const channel = {
            id: 'chan-lock', guildId: 'guild', type: ChannelType.GuildText,
            permissionOverwrites: {
                cache: new Map([['guild', { allow: { has: (b) => allow.has(b) }, deny: { has: (b) => deny.has(b) } }]]),
                edit: async (id, value) => {
                    edits.push(value.SendMessages);
                    if (value.SendMessages === false) deny.add(P.SendMessages);
                    if (value.SendMessages === true) { deny.delete(P.SendMessages); allow.add(P.SendMessages); }
                    if (value.SendMessages === null) { deny.delete(P.SendMessages); allow.delete(P.SendMessages); }
                },
            },
        };
        const member = (id) => ({ id, permissionsIn: () => ({ has: () => true }), roles: { highest: { comparePositionTo: () => 1 } } });
        const guild = {
            id: 'guild', ownerId: 'owner',
            roles: { fetch: async () => new Map() },
            members: { fetch: async ({ user }) => member(user), fetchMe: async () => member('bot') },
            channels: { fetch: async () => channel },
        };
        guild.members.me = member('bot');
        channel.guild = guild;
        const replies = [];
        const mkMessage = (uid) => ({
            author: { id: uid }, guild, guildId: 'guild', channelId: 'chan-lock', channel,
            reply: async (p) => { replies.push(p.embeds?.[0]?.data?.description || p.content || ''); },
        });
        await cmd.execute({ client: {}, message: mkMessage('100000000000001501'), args: [], isSlash: false });
        assert.deepEqual(edits, [false]);
        assert.equal(db.getLockState('guild', 'chan-lock').previous, 'false', 'previous restriction recorded');
        await cmd.execute({ client: {}, message: mkMessage('100000000000001502'), args: ['unlock'], isSlash: false });
        assert.deepEqual(edits, [false, false], 'unlock RESTORES the previous deny instead of clearing it');
        assert.equal(db.getLockState('guild', 'chan-lock'), undefined);
        assert.match(replies.join('\n'), /destran|Destrancado|destran/i);
        // Sem registro (legado): unlock limpa como antes.
        await cmd.execute({ client: {}, message: mkMessage('100000000000001503'), args: ['desbloquear'], isSlash: false });
        assert.equal(edits[edits.length - 1], null);
    } finally { cleanup(); db.raw.close(); }
});

test('status separates public health from admin diagnostics and never claims all-clear with failures', async () => {
    const db = createStore(':memory:');
    db.enqueueJob('job-failed', 'guild', 'reminder', {}, 1);
    db.raw.prepare("UPDATE jobs SET status='failed', outcome='permanent_error' WHERE id='job-failed'").run();
    const settings = { prefix: '!', modules: { tickets: true, giveaway: false, automod: true } };
    const config = { ...baseConfig(settings), forGuild: () => settings };
    const { cmd, cleanup } = loadCommand('../dist/commands/util/status', { '../dist/core/database': db, '../dist/core/config': config }, ['../dist/core/embed', '../dist/core/cooldown']);
    try {
        const mkInteraction = (uid, admin) => ({
            guildId: 'guild', user: { id: uid },
            memberPermissions: { has: () => admin },
            guild: { channels: { cache: new Map() } },
            reply: async () => {},
        });
        const client = {
            ws: { ping: 12 }, uptime: 7200000, isReady: () => true,
            options: { intents: { has: (b) => b === GatewayIntentBits.GuildMessages } },
            user: { displayAvatarURL: () => '' },
        };
        const repliesAdmin = [];
        const ia = mkInteraction('100000000000001601', true);
        ia.reply = async (p) => { repliesAdmin.push(p); };
        await cmd.execute({ client, interaction: ia, isSlash: true });
        const adminText = JSON.stringify(repliesAdmin[0].embeds[0].data);
        assert.match(adminText, /operacional com pendências/, 'health line reflects the failed job');
        assert.doesNotMatch(adminText, /Tudo certo/);
        assert.match(adminText, /Módulos/);
        assert.match(adminText, /Agendador/);
        assert.match(adminText, /conteúdo de mensagens/);
        const repliesUser = [];
        const iu = mkInteraction('100000000000001602', false);
        iu.reply = async (p) => { repliesUser.push(p); };
        await cmd.execute({ client, interaction: iu, isSlash: true });
        const userText = JSON.stringify(repliesUser[0].embeds[0].data);
        assert.doesNotMatch(userText, /Módulos/, 'non-admin does not get installation diagnostics');
        assert.match(userText, /pendências/);
    } finally { cleanup(); db.raw.close(); }
});


test('smoke: every migrated command executes its cooldown wiring without ReferenceError', async () => {
    const db = createStore(':memory:');
    const settings = {
        prefix: '!', modules: { tickets: true, giveaway: true, automod: true },
        tickets: { supportRoleId: '300000000000000003', categories: ['Suporte'], categoryId: '' },
        logs: { enabled: false, channelId: '' }, welcome: { enabled: false, channelId: '' },
        sugestoes: { channelId: '', anonymousDefault: false, createThread: false },
        tempban: { defaultDays: 7, maxDays: 30 },
    };
    const config = { embedColor: '#102C30', emoji: '🌀', token: 'synthetic', forGuild: () => settings, updateGuild: () => {} };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': config }, ['../dist/core/embed', '../dist/core/cooldown']);
    try {
        const { loadCommands } = require('../dist/core/loader');
        const client = {};
        loadCommands(client);
        assert.ok(client.commands.size >= 35, `expected full command set, got ${client.commands.size}`);
        const fakeMember = (id) => ({
            id, user: { id, tag: `${id}#0001`, bot: false },
            guild: { id: 'guild', name: 'Guild' },
            permissions: { has: () => true },
            permissionsIn: () => ({ has: () => true }),
            roles: { highest: { position: id === 'bot' ? 10 : 5, comparePositionTo: () => 1 }, cache: new Map() },
            ban: async () => {}, kick: async () => {}, timeout: async () => {}, send: async () => {},
            moderatable: true, displayAvatarURL: () => '',
        });
        const fakeChannel = {
            id: 'chan', guildId: 'guild', type: ChannelType.GuildText, isTextBased: () => true,
            send: async () => ({ id: 'm1', edit: async () => {} }),
            permissionOverwrites: { cache: new Map(), edit: async () => {} },
            setRateLimitPerUser: async () => {}, bulkDelete: async () => new Map(),
        };
        const fakeGuild = {
            id: 'guild', name: 'Guild', ownerId: 'owner', memberCount: 3, createdTimestamp: 0,
            premiumTier: 0, premiumSubscriptionCount: 0, iconURL: () => '',
            channels: { cache: new Map(), fetch: async () => fakeChannel },
            roles: { cache: new Map(), fetch: async () => new Map() },
            members: { cache: new Map(), fetch: async (arg) => fakeMember(typeof arg === 'string' ? arg : arg.user), fetchMe: async () => fakeMember('bot') },
        };
        fakeGuild.members.me = fakeMember('bot');
        const failures = [];
        let seq = 0;
        for (const cmd of client.commands.values()) {
            const uid = `4000000000000000${String(seq++).padStart(2, '0')}`;
            const confirmMsg = {
                id: 'confirm-1', channelId: 'chan', edit: async () => {},
                awaitMessageComponent: async () => ({ customId: 'fake:sim', user: { id: uid }, guildId: 'guild', channelId: 'chan', message: { id: 'confirm-1' }, update: async () => {} }),
            };
            const interaction = {
                guild: fakeGuild, guildId: 'guild', channel: fakeChannel, channelId: 'chan',
                user: { id: uid, tag: 'u#0001', username: 'u' },
                member: fakeMember(uid), memberPermissions: { has: () => true },
                deferred: false, replied: false,
                options: {
                    getString: (n) => ({ motivo: 'sintético', titulo: 'T', descricao: 'D', tempo: '1h', mensagem: 'oi', pergunta: 'P?', opcoes: 'A, B', texto: 'oi', prefixo: '!!', cor: '#FF0000' })[n] ?? null,
                    getInteger: () => 1, getBoolean: () => false,
                    getUser: () => ({ id: '400000000000000099', tag: 'alvo#0001' }),
                    getChannel: () => fakeChannel, getRole: () => ({ id: '300000000000000003' }),
                    getSubcommand: () => 'ver',
                },
                deferReply: async function () { this.deferred = true; },
                editReply: async () => confirmMsg,
                reply: async () => confirmMsg,
                followUp: async () => confirmMsg,
            };
            const message = {
                author: { id: uid, tag: 'u#0001' }, member: fakeMember(uid), guild: fakeGuild,
                guildId: 'guild', channel: fakeChannel, channelId: 'chan', content: '!x',
                reply: async () => confirmMsg,
            };
            try {
                await cmd.execute({ client, interaction, message, args: [], isSlash: true });
            } catch (error) {
                if (error instanceof ReferenceError) failures.push(`${cmd.data.name}: ${error.message}`);
            }
        }
        assert.deepEqual(failures, [], `ReferenceErrors (cooldown/TDZ class): ${failures.join('; ')}`);
    } finally { cleanup(); db.raw.close(); }
});

test('lock edit failure rolls back the just-created lock record', async () => {
    const db = createStore(':memory:');
    const config = { ...baseConfig({}), forGuild: () => ({}) };
    const { cmd, cleanup } = loadCommand('../dist/commands/mod/lock', { '../dist/core/database': db, '../dist/core/config': config }, ['../dist/core/embed', '../dist/core/cooldown', '../dist/core/permissions']);
    try {
        const channel = {
            id: 'chan-fail', guildId: 'guild', type: ChannelType.GuildText,
            permissionOverwrites: {
                cache: new Map(),
                fetch: async () => null,
                edit: async () => { throw Object.assign(new Error('Missing Access'), { code: 50013 }); },
            },
        };
        const member = (id) => ({ id, permissionsIn: () => ({ has: () => true }), roles: { highest: { comparePositionTo: () => 1 } } });
        const guild = {
            id: 'guild', ownerId: 'owner',
            roles: { fetch: async () => new Map() },
            members: { fetch: async ({ user }) => member(user), fetchMe: async () => member('bot') },
            channels: { fetch: async () => channel },
        };
        channel.guild = guild;
        guild.members.me = member('bot');
        const replies = [];
        await cmd.execute({
            client: {}, isSlash: false, args: [],
            message: {
                author: { id: '100000000000001701' }, guild, guildId: 'guild', channelId: 'chan-fail', channel,
                reply: async (p) => { replies.push(p.embeds?.[0]?.data?.description || ''); },
            },
        });
        assert.equal(db.getLockState('guild', 'chan-fail'), undefined, 'orphan lock record rolled back');
        assert.match(replies.join('\n'), /Não consegui/);
        // claimLockState: first writer wins (corrida entre moderadores).
        assert.equal(db.claimLockState('guild', 'chan-race', 'false').changes, 1);
        assert.equal(db.claimLockState('guild', 'chan-race', 'true').changes, 0);
        assert.equal(db.getLockState('guild', 'chan-race').previous, 'false');
    } finally { cleanup(); db.raw.close(); }
});

test('lease-expiry handler fires for jobs exhausted by expired leases', () => {
    const db = createStore(':memory:');
    const seen = [];
    const { setLeaseFailureHandler } = require('../dist/core/store');
    setLeaseFailureHandler((dying) => { seen.push(...dying.map(d => d.id)); });
    try {
        db.enqueueJob('job-lease', 'guild', 'reminder', {}, 1);
        const claimed = db.claimJob(10, 100);
        assert.equal(claimed.attempts, 1);
        // Simula 4 crash-loops: expira e reivindica até attempts=5, depois expira de novo.
        let now = 1000;
        for (let i = 0; i < 5; i++) { db.claimJob(now + 200, 100); now += 200; }
        db.claimJob(now + 500, 100);
        assert.deepEqual(seen, ['job-lease']);
        assert.equal(db.raw.prepare('SELECT status,outcome FROM jobs WHERE id=?').get('job-lease').status, 'failed');
    } finally { setLeaseFailureHandler(null); db.raw.close(); }
});
