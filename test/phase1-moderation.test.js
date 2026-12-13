const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync, readFileSync, existsSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-mod-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

function inject(mocks) {
    for (const [name, exports] of Object.entries(mocks)) require.cache[require.resolve(name)] = { exports };
    for (const p of ['../dist/core/embed', '../dist/core/confirm', '../dist/core/logs', '../dist/core/cooldown', '../dist/core/moderation-audit']) {
        try { delete require.cache[require.resolve(p)]; } catch { /* not built yet */ }
    }
    return () => {
        for (const name of Object.keys(mocks)) delete require.cache[require.resolve(name)];
        for (const p of ['../dist/core/embed', '../dist/core/confirm', '../dist/core/logs', '../dist/core/cooldown', '../dist/core/moderation-audit']) {
            try { delete require.cache[require.resolve(p)]; } catch { /* noop */ }
        }
    };
}
function fresh(path) { delete require.cache[require.resolve(path)]; }

const baseConfig = () => ({
    embedColor: '#102C30', emoji: '🌀',
    forGuild: () => ({ logs: { enabled: false, channelId: '' }, tempban: { defaultDays: 7, maxDays: 30 }, modules: {} }),
});

function makeSlash({ db, userId, alvo, guild, replies }) {
    const interaction = {
        guild, guildId: guild.id, channel: { id: 'chan', guildId: 'guild' }, channelId: 'chan',
        user: { id: userId, tag: `${userId}#0001` },
        member: { id: userId, permissions: { has: () => true }, roles: { highest: { position: 10, comparePositionTo: () => 1 } } },
        deferred: false, replied: false,
        options: {
            getUser: () => ({ id: alvo.id }),
            getString: (n) => n === 'motivo' ? 'spam' : null,
            getInteger: (n) => n === 'dias' ? 7 : null,
        },
        deferReply: async function () { this.deferred = true; },
        editReply: async (payload) => {
            replies.push(payload);
            const yes = payload.components?.[0]?.toJSON?.().components?.find(c => c.custom_id?.endsWith(':sim'))?.custom_id;
            return {
                id: 'confirm-1', channelId: 'chan',
                awaitMessageComponent: async () => ({
                    user: { id: userId }, guildId: 'guild', channelId: 'chan',
                    message: { id: 'confirm-1' }, customId: yes || 'x:sim', update: async () => {},
                }),
                edit: async () => {},
            };
        },
        reply: async (payload) => { replies.push(payload); },
    };
    return interaction;
}

function makeGuild({ alvo, unbanBehavior = 'ok', banReasonRef }) {
    const guild = {
        id: 'guild', name: 'Guild', ownerId: 'owner',
        roles: { fetch: async () => new Map() },
        channels: { fetch: async () => ({ id: 'chan', guildId: 'guild' }) },
        members: {
            fetchMe: async () => ({ id: 'bot', permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10, comparePositionTo: () => 1 } } }),
            fetch: async (arg) => {
                const user = typeof arg === 'string' ? arg : arg.user;
                return user === alvo.id
                    ? alvo
                    : { id: user, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10, comparePositionTo: () => 1 } } };
            },
            unban: async () => {
                if (unbanBehavior === 'fail') throw Object.assign(new Error('rate limited'), { status: 429 });
                guild.unbanned = (guild.unbanned || 0) + 1;
            },
        },
        bans: { fetch: async () => ({ reason: banReasonRef?.value }) },
    };
    return guild;
}

function makeAlvo(id, hooks = {}) {
    return {
        id, user: { tag: `${id}#0001`, id },
        guild: { id: 'guild', name: 'Guild' },
        roles: { highest: { position: 1, comparePositionTo: () => -1 } },
        ban: async (opts) => { hooks.banReason = opts.reason; if (hooks.banFails) throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); },
        send: async () => {},
    };
}

const desc = (replies) => replies.map(r => r.embeds?.[0]?.data?.description || r.content || '').join('\n');

test('moderation audit falls back to a durable outbox and replays idempotently', (t) => {
    const dir = fixture(t);
    const outbox = join(dir, 'outbox.jsonl');
    const db = createStore(':memory:');
    try {
        const { recordModerationAudit, replayOutbox } = require('../dist/core/moderation-audit');
        const failing = { registrarAcao: () => { throw new Error('disk full (synthetic)'); } };
        const r1 = recordModerationAudit(failing, { guildId: 'guild', moderatorId: 'mod', targetId: 'alvo', action: 'ban', reason: 'spam' }, outbox);
        assert.equal(r1.recorded, false);
        assert.equal(r1.queued, true);
        assert.equal(readFileSync(outbox, 'utf8').trim().split('\n').length, 1);
        const summary = replayOutbox(db, outbox);
        assert.equal(summary.replayed, 1);
        assert.equal(existsSync(outbox), false, 'outbox cleared after successful replay');
        assert.equal(db.getHistoricoAlvo('guild', 'alvo').length, 1);
        // Idempotency: replaying the same op again must not duplicate the row.
        const r2 = recordModerationAudit(failing, { guildId: 'guild', moderatorId: 'mod', targetId: 'alvo', action: 'ban', reason: 'spam', opId: r1.opId }, outbox);
        assert.equal(replayOutbox(db, outbox).replayed, 1);
        assert.equal(db.getHistoricoAlvo('guild', 'alvo').length, 1, 'op_id uniqueness prevents duplicates');
        void r2;
    } finally { db.raw.close(); }
});

test('moderation audit reports queue failure honestly without throwing', (t) => {
    const dir = fixture(t);
    const blocker = join(dir, 'blocker-file');
    require('node:fs').writeFileSync(blocker, 'x');
    const badPath = join(blocker, 'outbox.jsonl'); // parent is a file: mkdir/append must fail
    const { recordModerationAudit } = require('../dist/core/moderation-audit');
    const failing = { registrarAcao: () => { throw new Error('db down (synthetic)'); } };
    const r = recordModerationAudit(failing, { guildId: 'guild', moderatorId: 'mod', targetId: 'alvo', action: 'kick', reason: 'sair' }, badPath);
    assert.equal(r.recorded, false);
    assert.equal(r.queued, false);
    assert.ok(r.opId);
});

test('ban already applied is reported as success even when audit persistence fails', async (t) => {
    const dir = fixture(t);
    const outbox = join(dir, 'outbox.jsonl');
    process.env.AUDIT_OUTBOX_PATH = outbox;
    const db = createStore(':memory:');
    const realRegistrar = db.registrarAcao;
    db.registrarAcao = () => { throw new Error('disk full (synthetic)'); };
    const hooks = {};
    const alvo = makeAlvo('100000000000000101');
    const banReasonRef = { value: undefined };
    const guild = makeGuild({ alvo, banReasonRef });
    alvo.guild = guild;
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/ban');
    try {
        const ban = require('../dist/commands/mod/ban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000102', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await ban.execute({ client: {}, interaction, isSlash: true });
        const text = desc(replies);
        assert.match(text, /banido com sucesso/, 'Discord action truthfully reported');
        assert.doesNotMatch(text, /Não consegui banir/, 'no false failure after a successful ban');
        assert.equal(readFileSync(outbox, 'utf8').trim().split('\n').length, 1, 'audit queued in outbox');
        // Recovery: restore writer and replay.
        db.registrarAcao = realRegistrar;
        const { replayOutbox } = require('../dist/core/moderation-audit');
        assert.equal(replayOutbox(db, outbox).replayed, 1);
        assert.equal(db.getHistoricoAlvo('guild', '100000000000000101').length, 1);
    } finally { cleanup(); fresh('../dist/commands/mod/ban'); delete process.env.AUDIT_OUTBOX_PATH; db.raw.close(); }
});

test('softban with failing unban leaves a scheduled, verifiable recovery instead of a silent permanent ban', async (t) => {
    const db = createStore(':memory:');
    const hooks = {};
    const alvo = makeAlvo('100000000000000401');
    const banReasonRef = { value: undefined };
    const guild = makeGuild({ alvo, unbanBehavior: 'fail', banReasonRef });
    alvo.guild = guild;
    alvo.ban = async (opts) => { hooks.banReason = opts.reason; banReasonRef.value = opts.reason; };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/softban');
    try {
        const softban = require('../dist/commands/mod/softban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000402', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await softban.execute({ client: {}, interaction, isSlash: true });
        const text = desc(replies);
        assert.match(text, /pendente/i, 'moderator told the unban is pending recovery');
        assert.doesNotMatch(text, /legou softban|levou softban/);
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.ok(job, 'recovery job exists');
        assert.equal(job.status, 'pending');
        const payload = JSON.parse(job.payload);
        assert.equal(payload.softbanRecovery, true);
        assert.equal(payload.banReason, hooks.banReason, 'job pinned to the exact ban reason marker');
        assert.ok(job.due_at > Date.now() + 30_000, 'recovery job has a grace period (no claim before the ban exists)');
    } finally { cleanup(); fresh('../dist/commands/mod/softban'); db.raw.close(); }
});

test('softban completes immediately when unban works and cancels the recovery job', async (t) => {
    const db = createStore(':memory:');
    const hooks = {};
    const alvo = makeAlvo('100000000000000201');
    const banReasonRef = { value: undefined };
    const guild = makeGuild({ alvo, banReasonRef });
    alvo.guild = guild;
    alvo.ban = async (opts) => { hooks.banReason = opts.reason; banReasonRef.value = opts.reason; };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/softban');
    try {
        const softban = require('../dist/commands/mod/softban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000202', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await softban.execute({ client: {}, interaction, isSlash: true });
        assert.match(desc(replies), /levou softban/);
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.equal(job.status, 'cancelled');
        assert.equal(db.getHistoricoAlvo('guild', '100000000000000201')[0].acao, 'softban');
    } finally { cleanup(); fresh('../dist/commands/mod/softban'); db.raw.close(); }
});

test('tempban whose Discord ban fails cancels the scheduled job (no zombie review entry)', async (t) => {
    const db = createStore(':memory:');
    const hooks = { banFails: true };
    const alvo = makeAlvo('100000000000000301', hooks);
    const guild = makeGuild({ alvo, banReasonRef: { value: undefined } });
    alvo.guild = guild;
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/tempban');
    try {
        const tempban = require('../dist/commands/mod/tempban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000302', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        interaction.options.getInteger = () => 7;
        await tempban.execute({ client: {}, interaction, isSlash: true });
        assert.match(desc(replies), /Erro no tempban/);
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.equal(job.status, 'cancelled');
    } finally { cleanup(); fresh('../dist/commands/mod/tempban'); db.raw.close(); }
});

test('scheduler softban recovery verifies the ban marker before unbanning', async (t) => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/core/scheduler');
    try {
        const { perform } = require('../dist/core/scheduler');
        let currentReason = 'SionixBot softban marker-1: spam';
        let unbans = 0;
        const guild = {
            available: true,
            bans: { fetch: async () => ({ reason: currentReason }) },
            members: { unban: async () => { unbans++; } },
        };
        const client = { guilds: { fetch: async () => guild } };
        const job = { guild_id: 'guild', kind: 'tempban' };
        const payload = { userId: 'alvo-rec', banReason: 'SionixBot softban marker-1: spam', softbanRecovery: true, moderatorId: 'mod-rec', motivo: 'spam' };
        // Later moderator changed the ban: recovery must NOT unban.
        currentReason = 'moderator later action';
        assert.equal(await perform(client, job, payload), 'review_required');
        assert.equal(unbans, 0);
        // Marker intact: recovery unbans and audits.
        currentReason = payload.banReason;
        await perform(client, job, payload);
        assert.equal(unbans, 1);
        const rows = db.getHistoricoAlvo('guild', 'alvo-rec');
        // Fase 2: divergência do marcador também é auditada (softban-review),
        // além do registro da recuperação concluída.
        assert.deepEqual(rows.map(r => r.acao), ['softban-unban', 'softban-review']);
    } finally { cleanup(); fresh('../dist/core/scheduler'); db.raw.close(); }
});


test('auditNote distinguishes recorded, queued and double-failure states honestly', () => {
    const { auditNote } = require('../dist/core/moderation-audit');
    assert.equal(auditNote({ recorded: true, queued: false }), '');
    assert.match(auditNote({ recorded: false, queued: true }), /pendente de reconciliação/);
    assert.match(auditNote({ recorded: false, queued: false }), /não pôde ser persistido nem enfileirado/);
});

test('outbox replay quarantines malformed lines instead of blocking forever', (t) => {
    const dir = fixture(t);
    const outbox = join(dir, 'outbox.jsonl');
    const db = createStore(':memory:');
    try {
        const { replayOutbox } = require('../dist/core/moderation-audit');
        const good = JSON.stringify({ opId: 'op-good-1', guildId: 'guild', moderatorId: 'mod', targetId: 'alvo', action: 'ban', reason: 'spam' });
        require('node:fs').writeFileSync(outbox, '{"broken json\n' + good + '\n');
        const summary = replayOutbox(db, outbox);
        assert.equal(summary.replayed, 1);
        assert.equal(summary.malformed, 1);
        assert.equal(summary.remaining, 0);
        assert.equal(existsSync(outbox), false);
        assert.match(readFileSync(outbox + '.bad', 'utf8'), /broken json/);
        assert.equal(db.getHistoricoAlvo('guild', 'alvo').length, 1);
    } finally { db.raw.close(); }
});

test('ban with double audit failure (db+outbox) still reports the Discord success honestly', async (t) => {
    const dir = fixture(t);
    const blocker = join(dir, 'blocker');
    require('node:fs').writeFileSync(blocker, 'x');
    process.env.AUDIT_OUTBOX_PATH = join(blocker, 'outbox.jsonl');
    const db = createStore(':memory:');
    db.registrarAcao = () => { throw new Error('db down (synthetic)'); };
    const alvo = makeAlvo('100000000000000501');
    const guild = makeGuild({ alvo, banReasonRef: { value: undefined } });
    alvo.guild = guild;
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/ban');
    try {
        const ban = require('../dist/commands/mod/ban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000502', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await ban.execute({ client: {}, interaction, isSlash: true });
        const text = desc(replies);
        assert.match(text, /banido com sucesso/);
        assert.match(text, /não pôde ser persistido nem enfileirado/, 'double failure is not dressed as queued');
        assert.doesNotMatch(text, /pendente de reconciliação automática/);
    } finally { cleanup(); fresh('../dist/commands/mod/ban'); delete process.env.AUDIT_OUTBOX_PATH; db.raw.close(); }
});

test('softban pending reply stays honest when the recovery job is no longer pending', async (t) => {
    const db = createStore(':memory:');
    const hooks = {};
    const alvo = makeAlvo('100000000000000601');
    const banReasonRef = { value: undefined };
    const guild = makeGuild({ alvo, banReasonRef });
    alvo.guild = guild;
    alvo.ban = async (opts) => { hooks.banReason = opts.reason; banReasonRef.value = opts.reason; };
    // Simulate the recovery job being settled/cancelled before the reply:
    // the failing unban cancels/settles it as a side effect.
    guild.members.unban = async () => {
        const job = db.raw.prepare("SELECT id FROM jobs WHERE kind='tempban'").get();
        if (job) db.cancelJob('guild', job.id);
        throw Object.assign(new Error('boom'), { status: 500 });
    };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/softban');
    try {
        const softban = require('../dist/commands/mod/softban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000602', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await softban.execute({ client: {}, interaction, isSlash: true });
        const text = desc(replies);
        assert.match(text, /não está ativa/, 'moderator is not falsely told recovery is scheduled');
        assert.match(text, /continua banido/);
    } finally { cleanup(); fresh('../dist/commands/mod/softban'); db.raw.close(); }
});

test('scheduler softban recovery with no current ban retries then reviews, never unbans', async (t) => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/core/scheduler');
    try {
        const { perform } = require('../dist/core/scheduler');
        let unbans = 0;
        const guild = {
            available: true,
            bans: { fetch: async () => { throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); } },
            members: { unban: async () => { unbans++; } },
        };
        const client = { guilds: { fetch: async () => guild } };
        const payload = { userId: 'alvo-gone', banReason: 'SionixBot softban x', softbanRecovery: true, moderatorId: 'mod', motivo: 'spam' };
        // Fase 2 (A1): ausência de ban nas primeiras tentativas é retry
        // temporário (ban pode estar em voo); só a última vira revisão.
        await assert.rejects(perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 1 }, payload), (e) => e.status === 503);
        assert.equal(await perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 5 }, payload), 'review_required');
        assert.equal(unbans, 0);
    } finally { cleanup(); fresh('../dist/core/scheduler'); db.raw.close(); }
});


test('R1: job done with review_required outcome is NOT reported as softban success', async (t) => {
    const db = createStore(':memory:');
    const hooks = {};
    const alvo = makeAlvo('100000000000001001');
    const banReasonRef = { value: undefined };
    const guild = makeGuild({ alvo, banReasonRef });
    alvo.guild = guild;
    alvo.ban = async (opts) => { hooks.banReason = opts.reason; banReasonRef.value = opts.reason; };
    guild.members.unban = async () => {
        db.raw.prepare("UPDATE jobs SET status='done', outcome='review_required' WHERE kind='tempban'").run();
        throw Object.assign(new Error('boom'), { status: 500 });
    };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/softban');
    try {
        const softban = require('../dist/commands/mod/softban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000001002', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await softban.execute({ client: {}, interaction, isSlash: true });
        const text = desc(replies);
        assert.doesNotMatch(text, /levou softban/, 'review_required is not success');
        assert.match(text, /não está ativa|continua banido/);
    } finally { cleanup(); fresh('../dist/commands/mod/softban'); db.raw.close(); }
});

test('softban ban with unknown result but landed marker continues the flow instead of cancelling recovery', async (t) => {
    const db = createStore(':memory:');
    const hooks = {};
    const alvo = makeAlvo('100000000000001101');
    const banReasonRef = { value: undefined };
    const guild = makeGuild({ alvo, banReasonRef });
    alvo.guild = guild;
    alvo.ban = async (opts) => {
        hooks.banReason = opts.reason;
        banReasonRef.value = opts.reason; // servidor aplicou, resposta se perdeu
        throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/softban');
    try {
        const softban = require('../dist/commands/mod/softban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000001102', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await softban.execute({ client: {}, interaction, isSlash: true });
        assert.match(desc(replies), /levou softban/, 'landed ban recovered into a completed softban');
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.equal(job.status, 'cancelled');
    } finally { cleanup(); fresh('../dist/commands/mod/softban'); db.raw.close(); }
});

test('GOV-018 tempban: ban throws but probe confirms marker — success flow, job kept, audit recorded', async () => {
    const db = createStore(':memory:');
    const banReasonRef = { value: undefined };
    const alvo = makeAlvo('100000000000000501');
    const guild = makeGuild({ alvo, banReasonRef });
    alvo.guild = guild;
    alvo.ban = async (opts) => {
        banReasonRef.value = opts.reason;
        throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/tempban');
    try {
        const tempban = require('../dist/commands/mod/tempban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000502', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await tempban.execute({ client: {}, interaction, isSlash: true });
        assert.match(desc(replies), /foi banido/);
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.ok(job && job.status === 'pending', 'revisão agendada mantida');
        assert.equal(db.getHistoricoAlvo('guild', '100000000000000501')[0].acao, 'tempban');
    } finally { cleanup(); fresh('../dist/commands/mod/tempban'); db.raw.close(); }
});

test('GOV-018 tempban: ban throws and probe says not banned (10026) — job cancelled, honest error', async () => {
    const db = createStore(':memory:');
    const alvo = makeAlvo('100000000000000511');
    const guild = makeGuild({ alvo });
    alvo.guild = guild;
    alvo.ban = async () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013, status: 403 }); };
    guild.bans.fetch = async () => { throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/tempban');
    try {
        const tempban = require('../dist/commands/mod/tempban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000512', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await tempban.execute({ client: {}, interaction, isSlash: true });
        assert.match(desc(replies), /Erro no tempban/);
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.equal(job.status, 'cancelled');
        assert.equal(db.getHistoricoAlvo('guild', alvo.id).length, 0, 'sem auditoria de sucesso falso');
    } finally { cleanup(); fresh('../dist/commands/mod/tempban'); db.raw.close(); }
});

test('GOV-018 tempban: ban and probe both fail on network — review kept and unconfirmed audit recorded', async () => {
    const db = createStore(':memory:');
    const alvo = makeAlvo('100000000000000521');
    const guild = makeGuild({ alvo });
    alvo.guild = guild;
    alvo.ban = async () => { throw Object.assign(new Error('fetch failed'), { code: 'ECONNRESET' }); };
    guild.bans.fetch = async () => { throw Object.assign(new Error('fetch failed'), { code: 'ECONNRESET' }); };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': baseConfig() });
    fresh('../dist/commands/mod/tempban');
    try {
        const tempban = require('../dist/commands/mod/tempban');
        const replies = [];
        const interaction = makeSlash({ db, userId: '100000000000000522', alvo, guild, replies });
        guild.members.me = { id: 'bot', permissions: { has: () => false }, permissionsIn: () => ({ has: () => true }), roles: { highest: { position: 10 } } };
        await tempban.execute({ client: {}, interaction, isSlash: true });
        assert.match(desc(replies), /Não consegui confirmar/);
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.ok(job && job.status === 'pending', 'revisão mantida para verificação posterior');
        assert.equal(db.getHistoricoAlvo('guild', alvo.id)[0].acao, 'tempban-unconfirmed');
    } finally { cleanup(); fresh('../dist/commands/mod/tempban'); db.raw.close(); }
});
