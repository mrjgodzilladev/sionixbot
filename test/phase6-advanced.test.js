const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-p6-'));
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
const baseConfig = () => ({ embedColor: '#102C30', emoji: '🌀', forGuild: () => ({ logs: { enabled: false, channelId: '' }, modules: {} }) });

function member(id, position = 5) {
    return {
        id, user: { id, tag: `${id}#0001` }, guild: { id: 'guild', name: 'Guild' },
        roles: { highest: { position, comparePositionTo: () => 1 } },
        permissions: { has: () => true },
        permissionsIn: () => ({ has: () => true }),
        send: async () => {},
    };
}

function loadModCommand(name, mocks) {
    const cleanup = inject(mocks, ['../dist/core/embed', '../dist/core/confirm', '../dist/core/cooldown', '../dist/core/logs', '../dist/core/moderation-audit']);
    fresh(`../dist/commands/mod/${name}`);
    const cmd = require(`../dist/commands/mod/${name}`);
    return { cmd, cleanup: () => { cleanup(); fresh(`../dist/commands/mod/${name}`); } };
}

function slashInteraction({ alvo, guild, userId, replies, banState }) {
    return {
        guild, guildId: 'guild', channel: { id: 'chan', guildId: 'guild' }, channelId: 'chan',
        user: { id: userId, tag: 'mod#0001' },
        member: member(userId),
        deferred: false, replied: false,
        options: {
            getUser: () => ({ id: alvo.id }),
            getString: () => 'spam sintético',
            getInteger: () => 7,
        },
        deferReply: async function () { this.deferred = true; },
        editReply: async (payload) => {
            replies.push(payload);
            const yes = payload.components?.[0]?.toJSON?.().components?.find(c => c.custom_id?.endsWith(':sim'))?.custom_id;
            return {
                id: 'confirm-1', channelId: 'chan', edit: async () => {},
                awaitMessageComponent: async () => ({
                    customId: yes || 'x:sim', user: { id: userId }, guildId: 'guild',
                    channelId: 'chan', message: { id: 'confirm-1' }, update: async () => {},
                }),
            };
        },
        reply: async (p) => { replies.push(p); },
    };
}

const desc = (replies) => replies.map(r => r.embeds?.[0]?.data?.description || r.content || '').join('\n');

test('ban with unknown network result but landed ban completes truthfully', async () => {
    const db = createStore(':memory:');
    const alvo = member('100000000000005101', 1);
    let banApplied = false;
    alvo.ban = async () => {
        banApplied = true;
        throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' });
    };
    const guild = {
        id: 'guild', name: 'Guild', ownerId: 'owner',
        roles: { fetch: async () => new Map() },
        channels: { fetch: async () => ({ id: 'chan', guildId: 'guild' }) },
        members: {
            fetch: async (arg) => (typeof arg === 'string' || arg.user) && (arg.user || arg) === alvo.id ? alvo : member(typeof arg === 'string' ? arg : arg.user),
            fetchMe: async () => member('bot'),
            me: member('bot'),
        },
        bans: { fetch: async () => (banApplied ? { reason: 'qualquer', user: alvo.user } : (() => { throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); })()) },
    };
    alvo.guild = guild;
    const { cmd, cleanup } = loadModCommand('ban', { '../dist/core/database': db, '../dist/core/config': baseConfig() });
    try {
        const replies = [];
        await cmd.execute({
            client: {}, isSlash: true,
            interaction: slashInteraction({ alvo, guild, userId: '100000000000005102', replies }),
        });
        assert.match(desc(replies), /banido com sucesso/);
        assert.equal(db.getHistoricoAlvo('guild', alvo.id)[0].acao, 'ban');
    } finally { cleanup(); db.raw.close(); }
});

test('ban with unknown result and no landed ban is audited as unconfirmed, never as success', async () => {
    const db = createStore(':memory:');
    const alvo = member('100000000000005201', 1);
    alvo.ban = async () => { throw Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }); };
    const guild = {
        id: 'guild', name: 'Guild', ownerId: 'owner',
        roles: { fetch: async () => new Map() },
        channels: { fetch: async () => ({ id: 'chan', guildId: 'guild' }) },
        members: {
            fetch: async (arg) => ((typeof arg === 'string' ? arg : arg.user) === alvo.id ? alvo : member(typeof arg === 'string' ? arg : arg.user)),
            fetchMe: async () => member('bot'),
            me: member('bot'),
        },
        bans: { fetch: async () => { throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); } },
    };
    alvo.guild = guild;
    const { cmd, cleanup } = loadModCommand('ban', { '../dist/core/database': db, '../dist/core/config': baseConfig() });
    try {
        const replies = [];
        await cmd.execute({
            client: {}, isSlash: true,
            interaction: slashInteraction({ alvo, guild, userId: '100000000000005202', replies }),
        });
        assert.doesNotMatch(desc(replies), /banido com sucesso/);
        assert.match(desc(replies), /confirmar se o banimento foi aplicado/);
        assert.equal(db.getHistoricoAlvo('guild', alvo.id)[0].acao, 'ban-unconfirmed');
    } finally { cleanup(); db.raw.close(); }
});

test('ticket close with deleted channel propagates without recording a close', async () => {
    const { ChannelType } = require('discord.js');
    const db = createStore(':memory:');
    try {
        const { closeTicket } = require('../dist/modules/tickets/close');
        db.createTicket('guild', 'chan-gone', 'owner-1', 'Suporte');
        const guild = {
            id: 'guild',
            roles: { fetch: async () => new Map() },
            members: {
                fetchMe: async () => ({ id: 'bot', permissionsIn: () => ({ has: () => true }) }),
                fetch: async ({ user }) => ({ id: user, roles: { cache: new Map() }, permissions: { has: () => true }, permissionsIn: () => ({ has: () => true }) }),
            },
            channels: { fetch: async () => { throw Object.assign(new Error('Unknown Channel'), { code: 10003 }); } },
        };
        const channel = { id: 'chan-gone', guildId: 'guild', type: ChannelType.GuildText };
        await assert.rejects(
            closeTicket({ store: db, getSettings: () => ({ supportRoleId: 'support' }), guild, channelId: channel.id, userId: 'owner-1' }),
            /Unknown Channel/,
        );
        assert.equal(db.getTicketByChannel('guild', 'chan-gone').status, 'aberto', 'record stays open (reconciled on next open attempt)');
    } finally { db.raw.close(); }
});

test('restart recovery: ticket and job survive store reopen', (t) => {
    const dir = fixture(t);
    const file = join(dir, 'restart.db');
    let db = createStore(file);
    db.createTicket('guild', 'chan-1', 'user-1', 'Suporte');
    db.enqueueJob('job-restart', 'guild', 'reminder', { userId: 'user-1' }, 100);
    db.claimJob(150, 1000);
    db.raw.close();
    db = createStore(file);
    try {
        assert.equal(db.findOpenTicket('guild', 'user-1').channel_id, 'chan-1');
        const reclaimed = db.claimJob(2000, 1000);
        assert.equal(reclaimed.id, 'job-restart');
        assert.equal(reclaimed.attempts, 2);
    } finally { db.raw.close(); }
});

test('property invariants over seeded random ops (seed reproduzível)', () => {
    // PRNG determinístico (mulberry32) — seed fixa registrada para reproduzir falhas.
    const SEED = 20261212;
    let state = SEED >>> 0;
    const rand = () => {
        state = (state + 0x6D2B79F5) >>> 0;
        let z = state;
        z = Math.imul(z ^ (z >>> 15), z | 1);
        z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
        return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
    };
    const db = createStore(':memory:');
    try {
        const guilds = ['guild-a', 'guild-b'];
        const users = ['u1', 'u2', 'u3', 'u4', 'u5'];
        const revisions = { 'guild-a': 0, 'guild-b': 0 };
        let jobSeq = 0;
        for (let step = 0; step < 200; step++) {
            const guild = guilds[Math.floor(rand() * 2)];
            const user = users[Math.floor(rand() * users.length)];
            const op = Math.floor(rand() * 5);
            if (op === 0) {
                try { db.createTicket(guild, `chan-${step}`, user, 'Suporte'); } catch { /* duplicado esperado */ }
            } else if (op === 1) {
                const open = db.listOpenTickets(guild);
                if (open.length) db.closeTicket(guild, open[0].channel_id, user, 'seeded');
            } else if (op === 2) {
                db.addWarn(guild, user, 'mod', `motivo-${guild}`);
            } else if (op === 3) {
                db.enqueueJob(`job-${guild}-${jobSeq++}`, guild, 'reminder', { userId: user }, step);
            } else {
                const snapRev = revisions[guild];
                const ok = db.replaceSettings(guild, snapRev, { prefix: `p${step}` });
                if (ok) revisions[guild] = snapRev + 1;
                else if (rand() < 0.5) revisions[guild] = snapRev; // escrita perdida não deve avançar a revisão esperada
            }
            if (step % 50 === 49) {
                for (const g of guilds) {
                    const openUsers = db.listOpenTickets(g).map(tk => tk.user_id);
                    assert.equal(new Set(openUsers).size, openUsers.length, `ticket duplicado aberto em ${g} (step ${step}, seed ${SEED})`);
                    for (const w of db.getWarns(g, users[0])) assert.ok(w.reason.startsWith(`motivo-${g}`), `warn vazou entre guilds (seed ${SEED})`);
                    const snap = db.getSettingsSnapshot(g);
                    assert.equal(snap?.revision ?? 0, revisions[g], `revisão divergente em ${g} (seed ${SEED})`);
                }
            }
        }
        console.log(`property seed=${SEED} steps=200 invariants=ok`);
    } finally { db.raw.close(); }
});

test('softban: ban throws unknown-result but conference fetch finds the marker -> flow completes (A2)', async () => {
    const db = createStore(':memory:');
    const alvo = member('100000000000005301', 1);
    let banReason = null;
    alvo.ban = async (opts) => {
        banReason = opts.reason; // servidor aplicou, resposta se perdeu
        const err = new Error('socket hang up');
        err.cause = { code: 'ECONNRESET' };
        throw err;
    };
    const guild = {
        id: 'guild', name: 'Guild', ownerId: 'owner',
        roles: { fetch: async () => new Map() },
        channels: { fetch: async () => ({ id: 'chan', guildId: 'guild' }) },
        members: {
            fetch: async (arg) => ((typeof arg === 'string' ? arg : arg.user) === alvo.id ? alvo : member(typeof arg === 'string' ? arg : arg.user)),
            fetchMe: async () => member('bot'),
            me: member('bot'),
            unban: async () => {},
        },
        bans: { fetch: async () => ({ reason: banReason, user: alvo.user }) },
    };
    alvo.guild = guild;
    const { cmd, cleanup } = loadModCommand('softban', { '../dist/core/database': db, '../dist/core/config': baseConfig() });
    try {
        const replies = [];
        await cmd.execute({
            client: {}, isSlash: true,
            interaction: slashInteraction({ alvo, guild, userId: '100000000000005302', replies }),
        });
        assert.match(desc(replies), /levou softban/, 'marker encontrado na conferência completa o fluxo (A2)');
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.equal(job.status, 'cancelled', 'recovery job cancelled after immediate success');
    } finally { cleanup(); db.raw.close(); }
});

test('softban: unknown ban result + conference fetch failing keeps recovery job (never cancels)', async () => {
    const db = createStore(':memory:');
    const alvo = member('100000000000005401', 1);
    alvo.ban = async () => { throw Object.assign(new Error('socket hang up'), { cause: { code: 'ECONNRESET' } }); };
    const guild = {
        id: 'guild', name: 'Guild', ownerId: 'owner',
        roles: { fetch: async () => new Map() },
        channels: { fetch: async () => ({ id: 'chan', guildId: 'guild' }) },
        members: {
            fetch: async (arg) => ((typeof arg === 'string' ? arg : arg.user) === alvo.id ? alvo : member(typeof arg === 'string' ? arg : arg.user)),
            fetchMe: async () => member('bot'),
            me: member('bot'),
            unban: async () => {},
        },
        bans: { fetch: async () => { throw Object.assign(new Error('still down'), { status: 503 }); } },
    };
    alvo.guild = guild;
    const { cmd, cleanup } = loadModCommand('softban', { '../dist/core/database': db, '../dist/core/config': baseConfig() });
    try {
        const replies = [];
        await cmd.execute({
            client: {}, isSlash: true,
            interaction: slashInteraction({ alvo, guild, userId: '100000000000005402', replies }),
        });
        assert.match(desc(replies), /Não consegui confirmar/);
        const job = db.raw.prepare("SELECT * FROM jobs WHERE kind='tempban'").get();
        assert.equal(job.status, 'pending', 'recovery job kept for later verification');
        assert.equal(db.getHistoricoAlvo('guild', alvo.id)[0].acao, 'softban-unconfirmed');
    } finally { cleanup(); db.raw.close(); }
});

test('ban unknown via nested cause.code also resolves through landed check', async () => {
    const db = createStore(':memory:');
    const alvo = member('100000000000005501', 1);
    let banApplied = false;
    alvo.ban = async () => {
        banApplied = true;
        const err = new Error('fetch failed');
        err.cause = { code: 'ECONNRESET' };
        throw err;
    };
    const guild = {
        id: 'guild', name: 'Guild', ownerId: 'owner',
        roles: { fetch: async () => new Map() },
        channels: { fetch: async () => ({ id: 'chan', guildId: 'guild' }) },
        members: {
            fetch: async (arg) => ((typeof arg === 'string' ? arg : arg.user) === alvo.id ? alvo : member(typeof arg === 'string' ? arg : arg.user)),
            fetchMe: async () => member('bot'),
            me: member('bot'),
        },
        bans: { fetch: async () => (banApplied ? { reason: 'x', user: alvo.user } : (() => { throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); })()) },
    };
    alvo.guild = guild;
    const { cmd, cleanup } = loadModCommand('ban', { '../dist/core/database': db, '../dist/core/config': baseConfig() });
    try {
        const replies = [];
        await cmd.execute({
            client: {}, isSlash: true,
            interaction: slashInteraction({ alvo, guild, userId: '100000000000005502', replies }),
        });
        assert.match(desc(replies), /banido com sucesso/, 'nested cause detected as unknown-result, landed confirmed');
    } finally { cleanup(); db.raw.close(); }
});
