const assert = require('node:assert/strict');
const { test, after } = require('node:test');
// Keepalive de harness: timers de drain/scheduler do produto são unref()
// (correto em produção). Em isolamento por processo (Node 22, sem
// --test-isolation=none) a event loop esvaziava e o runner cancelava os
// testes com promessas pendentes. Um handle ref'd mantém o loop do arquivo.
const keepalive = setInterval(() => {}, 250);
after(() => clearInterval(keepalive));

const { createStore } = require('../dist/core/store');

function inject(mocks) {
    for (const [name, exports] of Object.entries(mocks)) require.cache[require.resolve(name)] = { exports };
    return () => { for (const name of Object.keys(mocks)) delete require.cache[require.resolve(name)]; };
}
function fresh(path) { delete require.cache[require.resolve(path)]; }

test('shutdown drains jobs before destroying the client and closes the store last', async () => {
    fresh('../dist/core/lifecycle');
    const { createShutdown } = require('../dist/core/lifecycle');
    const steps = [];
    const stop = createShutdown({
        async stopJobs() { steps.push('jobs'); },
        async destroyClient() { steps.push('client'); },
        closeStore() { steps.push('store'); },
    });
    await stop();
    assert.deepEqual(steps, ['jobs', 'client', 'store']);
});

test('shutdown proceeds after a bounded drain timeout instead of hanging forever', async () => {
    fresh('../dist/core/lifecycle');
    const { createShutdown } = require('../dist/core/lifecycle');
    const steps = [];
    const stop = createShutdown({
        stopJobs: () => new Promise(() => { /* never settles */ }),
        async destroyClient() { steps.push('client'); },
        closeStore() { steps.push('store'); },
        drainTimeoutMs: 40,
    });
    const started = Date.now();
    await stop();
    assert.ok(Date.now() - started < 2000, 'did not hang on stuck jobs');
    assert.deepEqual(steps, ['client', 'store']);
});

test('shutdown still closes the store when an earlier step fails and surfaces the error', async () => {
    fresh('../dist/core/lifecycle');
    const { createShutdown } = require('../dist/core/lifecycle');
    const steps = [];
    const stop = createShutdown({
        async stopJobs() { steps.push('jobs'); throw new Error('drain failed (synthetic)'); },
        async destroyClient() { steps.push('client'); },
        closeStore() { steps.push('store'); },
    });
    await assert.rejects(stop(), /drain failed/);
    assert.deepEqual(steps, ['jobs', 'client', 'store']);
});

test('lifecycle gate flags stopping state for event handlers', async () => {
    fresh('../dist/core/lifecycle');
    const lifecycle = require('../dist/core/lifecycle');
    try {
        assert.equal(lifecycle.isStopping(), false);
        const stop = lifecycle.createShutdown({
            async stopJobs() {}, async destroyClient() {}, closeStore() {},
        });
        const pending = stop();
        assert.equal(lifecycle.isStopping(), true, 'new operations are gated as soon as shutdown starts');
        await pending;
    } finally {
        lifecycle.resetLifecycleForTests?.();
    }
});

test('redact strips tokens and secrets from diagnostic strings', () => {
    const { redact } = require('../dist/core/redact');
    const fakeToken = 'AAAAAAAAAAAAAAAAAAAAAAAA.BBBBBB.CCCCCCCCCCCCCCCCCCCCCCCCCCCCC';
    assert.equal(redact(`falha token=${fakeToken} fim`).includes(fakeToken), false);
    assert.match(redact('DISCORD_TOKEN=segredo123'), /\[REDACTED\]/);
    assert.match(redact('Bearer abcdefghij'), /\[REDACTED\]/);
    assert.match(redact('mfa.payloadvaluehere'), /\[REDACTED\]/);
    assert.equal(redact('mensagem normal sem segredo'), 'mensagem normal sem segredo');
});

test('logger prints error stacks redacted instead of dropping diagnostics', async () => {
    const original = console.error;
    const lines = [];
    console.error = (...args) => { lines.push(args.join(' ')); };
    try {
        const log = require('../dist/core/logger');
        const err = new Error('falha sintética AAAAAAAAAAAAAAAAAAAAAAAA.BBBBBB.CCCCCCCCCCCCCCCCCCCCCCCCCCCCC');
        err.stack = `Error: falha\n    at lugar (${'AAAAAAAAAAAAAAAAAAAAAAAA.BBBBBB.CCCCCCCCCCCCCCCCCCCCCCCCCCCCC'})`;
        log.error('Erro fatal de teste:', err);
    } finally { console.error = original; }
    const joined = lines.join('\n');
    assert.match(joined, /at lugar/, 'stack preserved');
    assert.doesNotMatch(joined, /AAAAAAAAAAAAAAAAAAAAAAAA\.BBBBBB/, 'token redacted from stack');
});

test('automod does not claim removal when deleting the message fails', async () => {
    const db = createStore(':memory:');
    const settings = {
        prefix: '!',
        modules: { automod: true },
        automod: { blockInvites: true },
        trust: { enabled: false },
    };
    const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => settings };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': config });
    fresh('../dist/core/embed');
    fresh('../dist/events/messageCreate');
    try {
        const handler = require('../dist/events/messageCreate');
        const dms = [];
        let deleteCalls = 0;
        const message = {
            author: { bot: false, id: 'user-1', send: async (p) => { dms.push(p.embeds[0].data.description); } },
            guild: { id: 'guild' }, guildId: 'guild',
            member: { id: 'user-1', permissions: { has: () => false } },
            content: 'entra aí discord.gg/convite proibido',
            mentions: { users: new Map() },
            delete: async () => { deleteCalls++; throw Object.assign(new Error('Missing Access'), { code: 50013 }); },
            reply: async () => {},
        };
        await handler.execute(message, {});
        assert.equal(deleteCalls, 1);
        assert.equal(dms.length, 1);
        assert.doesNotMatch(dms[0], /foi removida/i, 'no false removal confirmation in DM');
        assert.match(dms[0], /não consegui remov/i);
    } finally { cleanup(); fresh('../dist/events/messageCreate'); fresh('../dist/core/embed'); db.raw.close(); }
});

test('automod confirms removal only after the delete succeeds', async () => {
    const db = createStore(':memory:');
    const settings = {
        prefix: '!',
        modules: { automod: true },
        automod: { blockInvites: true },
        trust: { enabled: false },
    };
    const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => settings };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': config });
    fresh('../dist/core/embed');
    fresh('../dist/events/messageCreate');
    try {
        const handler = require('../dist/events/messageCreate');
        const dms = [];
        const message = {
            author: { bot: false, id: 'user-2', send: async (p) => { dms.push(p.embeds[0].data.description); } },
            guild: { id: 'guild' }, guildId: 'guild',
            member: { id: 'user-2', permissions: { has: () => false } },
            content: 'discord.gg/convite de novo',
            mentions: { users: new Map() },
            delete: async () => {},
            reply: async () => {},
        };
        await handler.execute(message, {});
        assert.match(dms[0], /foi removida/i);
    } finally { cleanup(); fresh('../dist/events/messageCreate'); fresh('../dist/core/embed'); db.raw.close(); }
});

test('interaction handler refuses new work while shutting down', async () => {
    fresh('../dist/core/lifecycle');
    const lifecycle = require('../dist/core/lifecycle');
    const db = createStore(':memory:');
    const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => ({ modules: {} }) };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': config });
    fresh('../dist/core/embed');
    fresh('../dist/events/interactionCreate');
    try {
        const handler = require('../dist/events/interactionCreate');
        const stop = lifecycle.createShutdown({ async stopJobs() {}, async destroyClient() {}, closeStore() {} });
        void stop(); // marca encerrando sem aguardar (passos são imediatos)
        let replied = '';
        await handler.execute({
            guildId: 'guild', user: { id: 'user-9' },
            isChatInputCommand: () => true,
            reply: async (p) => { replied = p.embeds?.[0]?.data?.description || p.content || ''; },
        }, { commands: new Map() });
        assert.match(replied, /encerrando/i);
    } finally {
        lifecycle.resetLifecycleForTests?.();
        cleanup(); fresh('../dist/events/interactionCreate'); fresh('../dist/core/embed'); db.raw.close();
    }
});


test('redact also strips JSON secrets and Authorization headers', () => {
    const { redact } = require('../dist/core/redact');
    assert.doesNotMatch(redact('{"client_secret":"valor-sintetico-123"}'), /valor-sintetico-123/);
    assert.doesNotMatch(redact('Authorization: Basic abc123synthetic'), /abc123synthetic/);
    assert.match(redact('{"token":"abc"}'), /REDACTED/);
});

test('automod deletion failure also alerts moderation in the log channel', async () => {
    const db = createStore(':memory:');
    const settings = {
        prefix: '!',
        modules: { automod: true },
        automod: { blockInvites: true },
        trust: { enabled: false },
        logs: { enabled: true, channelId: 'log-chan' },
    };
    const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => settings };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': config });
    fresh('../dist/core/embed');
    fresh('../dist/core/logs');
    fresh('../dist/events/messageCreate');
    try {
        const handler = require('../dist/events/messageCreate');
        const logSent = [];
        const client = {
            user: { tag: 'bot#0001' },
            channels: { fetch: async (id) => id === 'log-chan' ? {
                isTextBased: () => true, guildId: 'guild',
                send: async (p) => { logSent.push(p); },
            } : null },
        };
        const message = {
            author: { bot: false, id: 'user-7', tag: 'user-7#0001', send: async () => {} },
            guild: { id: 'guild' }, guildId: 'guild',
            member: { id: 'user-7', permissions: { has: () => false } },
            content: 'discord.gg/convite proibido de novo',
            mentions: { users: new Map() },
            delete: async () => { throw Object.assign(new Error('Missing Access'), { code: 50013 }); },
            reply: async () => {},
        };
        await handler.execute(message, client);
        assert.equal(logSent.length, 1, 'moderation log channel alerted');
        assert.match(logSent[0].embeds[0].data.title, /AutoMod/);
    } finally { cleanup(); fresh('../dist/events/messageCreate'); fresh('../dist/core/logs'); fresh('../dist/core/embed'); db.raw.close(); }
});

test('studio refuses writes while the bot is shutting down (503)', async (t) => {
    fresh('../dist/core/lifecycle');
    fresh('../dist/web/server');
    fresh('../dist/web/start');
    const lifecycle = require('../dist/core/lifecycle');
    const { createStudio } = require('../dist/web/server');
    const { listen } = require('../dist/web/start');
    const net = require('node:net');
    const port = await new Promise(resolve => {
        const probe = net.createServer();
        probe.listen(0, '127.0.0.1', () => { const p = probe.address().port; probe.close(() => resolve(p)); });
    });
    const origin = `http://127.0.0.1:${port}`;
    const store = createStore(':memory:');
    const stopHttp = await listen(createStudio({
        origin, store,
        access: { ready: () => true, guilds: () => [], authorize: async () => null },
    }), port);
    try {
        const stop = lifecycle.createShutdown({ async stopJobs() {}, async destroyClient() {}, closeStore() {} });
        void stop(); // marca encerrando imediatamente
        const res = await fetch(`${origin}/auth/logout`, {
            method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}',
        });
        assert.equal(res.status, 503);
    } finally {
        lifecycle.resetLifecycleForTests?.();
        await stopHttp();
        store.raw.close();
    }
});
