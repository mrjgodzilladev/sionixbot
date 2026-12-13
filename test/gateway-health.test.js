// Regressão discord.js #11626 + remediação F-03/F-04/F-07/F-10.
// Enumeração usada: Status interno do wrapper (#14.27.0):
// Ready=0 Connecting=1 Reconnecting=2 Idle=3 Nearly=4 Disconnected=5
// WaitingForGuilds=6 Identifying=7 Resuming=8.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createStore } = require('../dist/core/store');
const { evaluateGatewayHealth } = require('../dist/core/gateway-health');

const READY = 0, CONNECTING = 1, RECONNECTING = 2, IDLE = 3, NEARLY = 4, DISCONNECTED = 5, WAITING = 6, IDENTIFYING = 7, RESUMING = 8;
const shard = (status, ping = 42) => ({ status, ping });
const fakeClient = ({ shards = [], isReady = true, wsStatus = 0, ping = 42, destroyed = false } = {}) => ({
    isReady: () => isReady,
    uptime: 60000,
    ws: { status: wsStatus, ping, destroyed, shards: new Map(shards.map((s, i) => [i, s])) },
});

test('isReady()=true com shard Idle NÃO é operacional (#11626)', () => {
    const h = evaluateGatewayHealth(fakeClient({ shards: [shard(IDLE)], isReady: true, wsStatus: READY }));
    assert.equal(h.operational, false);
    assert.equal(h.level, 'disconnected');
    assert.equal(h.pingMs, null);
});

test('ws.status pronto obsoleto com shard Connecting NÃO é operacional', () => {
    const h = evaluateGatewayHealth(fakeClient({ shards: [shard(CONNECTING)], isReady: true, wsStatus: READY }));
    assert.equal(h.level, 'connecting');
    assert.equal(h.operational, false);
});

test('Identifying é connecting; Resuming/Reconnecting é resuming', () => {
    assert.equal(evaluateGatewayHealth(fakeClient({ shards: [shard(IDENTIFYING)] })).level, 'connecting');
    assert.equal(evaluateGatewayHealth(fakeClient({ shards: [shard(RESUMING)] })).level, 'resuming');
    assert.equal(evaluateGatewayHealth(fakeClient({ shards: [shard(RECONNECTING)] })).level, 'resuming');
});

test('WaitingForGuilds: conectado sincronizando, NÃO operacional estrito (F-04)', () => {
    const h = evaluateGatewayHealth(fakeClient({ shards: [shard(WAITING, 12)] }));
    assert.equal(h.level, 'syncing');
    assert.equal(h.operational, false);
    assert.equal(h.connected, true);
    assert.equal(h.pingMs, 12);
});

test('mistura Disconnected+Connecting: disconnected tem precedência (F-10)', () => {
    const h = evaluateGatewayHealth(fakeClient({ shards: [shard(DISCONNECTED), shard(CONNECTING)] }));
    assert.equal(h.level, 'disconnected');
});

test('Nearly/Disconnected/Idle são disconnected, nunca operacional', () => {
    for (const st of [NEARLY, DISCONNECTED, IDLE]) {
        assert.equal(evaluateGatewayHealth(fakeClient({ shards: [shard(st)] })).level, 'disconnected');
    }
});

test('cliente destruído nunca é operacional, mesmo com shard Ready revive (F-03)', () => {
    const h = evaluateGatewayHealth(fakeClient({ shards: [shard(READY)], destroyed: true, isReady: () => true }));
    assert.equal(h.level, 'destroyed');
    assert.equal(h.operational, false);
    assert.equal(h.destroyed, true);
});

test('todos Ready: operacional com menor ping válido; transição Connecting->Ready', () => {
    const s = shard(CONNECTING, -1);
    const client = fakeClient({ shards: [shard(READY, 80), s] });
    assert.equal(evaluateGatewayHealth(client).operational, false);
    s.status = READY; s.ping = 25;
    const after = evaluateGatewayHealth(client);
    assert.equal(after.operational, true);
    assert.equal(after.level, 'ready');
    assert.equal(after.pingMs, 25);
});

test('ping: somente número finito >= 0; todo o resto vira null (F-07)', () => {
    for (const bad of [-1, NaN, Infinity, null, undefined, '', '33', {}]) {
        const h = evaluateGatewayHealth(fakeClient({ shards: [{ status: READY, ping: bad }] }));
        assert.equal(h.pingMs, null, `ping=${String(bad)} deve ser null`);
        assert.equal(h.operational, true, 'saúde não quebra com ping inválido');
    }
    assert.equal(evaluateGatewayHealth(fakeClient({ shards: [shard(READY, 0)] })).pingMs, 0);
});

test('robustez: getter hostil e cliente nulo produzem unknown sem lançar (F-07)', () => {
    const hostile = {};
    Object.defineProperty(hostile, 'ws', { get() { throw new Error('boom'); } });
    const h = evaluateGatewayHealth(hostile);
    assert.equal(h.level, 'unknown');
    assert.equal(h.operational, false);
    assert.equal(evaluateGatewayHealth(null).level, 'unknown');
    assert.equal(evaluateGatewayHealth(undefined).operational, false);
    assert.equal(evaluateGatewayHealth({}).operational, false);
});

test('fallback sem shards usa isReady (nunca só o status global)', () => {
    assert.equal(evaluateGatewayHealth({ isReady: () => true, ws: { ping: 9 } }).operational, true);
    assert.equal(evaluateGatewayHealth({ isReady: () => true, ws: { ping: 9 } }).viaFallback, true);
    assert.equal(evaluateGatewayHealth({ isReady: () => false, ws: { status: 0, ping: 9 } }).operational, false);
    const dead = evaluateGatewayHealth({ isReady: () => true, ws: { destroyed: true, ping: 9 } });
    assert.equal(dead.level, 'destroyed');
});

// --- Integração: embed de /status e gate do Studio ---
function inject(mocks, freshPaths = []) {
    for (const [name, exports] of Object.entries(mocks)) require.cache[require.resolve(name)] = { exports };
    for (const p of freshPaths) delete require.cache[require.resolve(p)];
    return () => {
        for (const name of Object.keys(mocks)) delete require.cache[require.resolve(name)];
        for (const p of freshPaths) delete require.cache[require.resolve(p)];
    };
}
let statusSeq = 0;
async function runStatus(client) {
    const db = createStore(':memory:');
    const settings = { prefix: '!', modules: { tickets: true, giveaway: true, automod: true } };
    const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => settings };
    const cleanup = inject(
        { '../dist/core/database': db, '../dist/core/config': config },
        ['../dist/core/embed', '../dist/commands/util/status'],
    );
    try {
        delete require.cache[require.resolve('../dist/commands/util/status')];
        const cmd = require('../dist/commands/util/status');
        const replies = [];
        const interaction = {
            guildId: 'guild', user: { id: `user-status-${++statusSeq}` },
            memberPermissions: { has: () => false },
            guild: { channels: { cache: new Map() } },
            reply: async (p) => { replies.push(p); },
        };
        await cmd.execute({ client, interaction, isSlash: true });
        return replies[0].embeds[0].data;
    } finally { cleanup(); db.raw.close(); }
}

test('/status: shard desconectado com isReady()=true NÃO se declara operacional', async () => {
    const data = await runStatus(fakeClient({ shards: [shard(IDLE)], isReady: true }));
    const text = JSON.stringify(data);
    assert.match(text, /desconectado/);
    assert.doesNotMatch(text, /\*\*Saúde:\*\* operacional/);
});

test('/status: Connecting aparece reconectando; WaitingForGuilds aparece sincronizando', async () => {
    const connecting = await runStatus(fakeClient({ shards: [shard(CONNECTING)], isReady: true }));
    assert.match(JSON.stringify(connecting), /reconectando/);
    const syncing = await runStatus(fakeClient({ shards: [shard(WAITING, 15)] }));
    const syncText = JSON.stringify(syncing);
    assert.match(syncText, /sincronizando/);
    assert.doesNotMatch(syncText, /\*\*Saúde:\*\* operacional/);
});

test('/status: todos Ready volta a operacional com ping', async () => {
    const data = await runStatus(fakeClient({ shards: [shard(READY, 42)] }));
    const text = JSON.stringify(data);
    assert.match(text, /operacional/);
    assert.match(text, /42 ms/);
});

test('Studio ready(): estrito por shard (WaitingForGuilds/destroyed/app errada recusam)', () => {
    const { discordAccess } = require('../dist/web/discord-access');
    const APP = '1581726491891204170';
    const mk = (client) => {
        client.application = { id: APP };
        client.guilds = { cache: new Map() };
        return discordAccess(client, APP, {});
    };
    assert.equal(mk(fakeClient({ shards: [shard(READY)] })).ready(), true);
    assert.equal(mk(fakeClient({ shards: [shard(WAITING)] })).ready(), false, 'sincronizando não libera o Studio');
    assert.equal(mk(fakeClient({ shards: [shard(READY)], destroyed: true })).ready(), false, 'destruído nunca libera');
    const wrongApp = fakeClient({ shards: [shard(READY)] });
    wrongApp.application = { id: '999999999999999999' };
    wrongApp.guilds = { cache: new Map() };
    assert.equal(discordAccess(wrongApp, APP, {}).ready(), false);
});

test('/ping: indisponível vira estado desconhecido, nunca -1ms; Ready mostra ping real', async () => {
    const cmd = require('../dist/commands/util/ping');
    const run = async (client, uid) => {
        const replies = [];
        await cmd.execute({
            client, isSlash: true,
            interaction: {
                user: { id: uid }, deferred: false,
                deferReply: async function () { this.deferred = true; },
                editReply: async (p) => { replies.push(p); },
                reply: async (p) => { replies.push(p); },
            },
        });
        return JSON.stringify(replies[0].embeds[0].data);
    };
    const down = await run(fakeClient({ shards: [shard(IDLE, -1)], isReady: true }), 'user-ping-down');
    assert.match(down, /indisponível/);
    assert.doesNotMatch(down, /-1ms/);
    const up = await run(fakeClient({ shards: [shard(READY, 33)] }), 'user-ping-up');
    assert.match(up, /33ms/);
});

test('/botinfo: WebSocket indisponível quando não há ping válido', async () => {
    const db = createStore(':memory:');
    const cleanup = inject(
        { '../dist/core/database': db },
        ['../dist/core/embed', '../dist/commands/util/botinfo'],
    );
    try {
        delete require.cache[require.resolve('../dist/commands/util/botinfo')];
        const cmd = require('../dist/commands/util/botinfo');
        const client = fakeClient({ shards: [shard(CONNECTING, -1)] });
        client.user = { tag: 'Fake#0001', displayAvatarURL: () => '' };
        client.guilds = { cache: new Map() };
        const replies = [];
        await cmd.execute({
            client, isSlash: true, message: null,
            interaction: {
                user: { id: 'user-botinfo' },
                reply: async (p) => { replies.push(p); },
            },
        });
        const text = JSON.stringify(replies[0].embeds[0].data);
        assert.match(text, /indisponível/);
        assert.doesNotMatch(text, /-1ms/);
    } finally { cleanup(); db.raw.close(); }
});

test('R3: getters hostis de shard degradam sem lancar (status e ping)', () => {
    const hostile = {};
    Object.defineProperty(hostile, 'status', { get() { throw new Error('boom-status'); } });
    Object.defineProperty(hostile, 'ping', { get() { throw new Error('boom-ping'); } });
    const h = evaluateGatewayHealth(fakeClient({ shards: [hostile] }));
    assert.equal(h.level, 'disconnected');
    assert.equal(h.operational, false);
    assert.equal(h.pingMs, null);
});

test('R5: constantes do helper igualam o Status publico do discord.js instalado', () => {
    const { Status } = require('discord.js');
    const gh = require('../dist/core/gateway-health');
    assert.equal(gh.SHARD_READY, Status.Ready);
    assert.equal(gh.SHARD_CONNECTING, Status.Connecting);
    assert.equal(gh.SHARD_WAITING_FOR_GUILDS, Status.WaitingForGuilds);
    assert.equal(gh.SHARD_DISCONNECTED, Status.Disconnected);
    assert.equal(gh.SHARD_RESUMING, Status.Resuming);
    assert.notEqual(gh.SHARD_READY, 3, 'Ready do wrapper (0) difere do @discordjs/ws (3) — nao intercambiar');
});

test('precedencia: resuming vence connecting em estado misto', () => {
    const h = evaluateGatewayHealth(fakeClient({ shards: [shard(RESUMING), shard(CONNECTING)] }));
    assert.equal(h.level, 'resuming');
});

test('/status destruido exibe encerrado, nunca operacional', async () => {
    const client = fakeClient({ shards: [shard(READY)], destroyed: true });
    const data = await runStatus(client);
    const text = JSON.stringify(data);
    assert.match(text, /encerrado/);
    assert.doesNotMatch(text, /✓.*operacional|Saúde:\*\* operacional/);
});

test('Studio ready() com application ausente nao lanca e recusa', () => {
    const { discordAccess } = require('../dist/web/discord-access');
    const client = fakeClient({ shards: [shard(READY)] });
    client.guilds = { cache: new Map() };
    const access = discordAccess(client, '1581726491891204170', {});
    assert.equal(access.ready(), false);
});

test('/ping nao-slash: indisponivel quando nao operacional, ping real quando pronto', async () => {
    const cmd = require('../dist/commands/util/ping');
    const runPrefix = async (client, uid) => {
        const replies = [];
        let edited = null;
        const message = {
            author: { id: uid },
            reply: async (p) => { replies.push(p); return { edit: async (p2) => { edited = p2; } }; },
        };
        await cmd.execute({ client, message, isSlash: false });
        return JSON.stringify((edited || replies[0]).embeds[0].data);
    };
    const down = await runPrefix(fakeClient({ shards: [shard(IDLE, -1)], isReady: true }), 'm1');
    assert.match(down, /indisponível/);
    const up = await runPrefix(fakeClient({ shards: [shard(READY, 21)] }), 'm2');
    assert.match(up, /21ms/);
});

test('R3: ping hostil com shard Ready degrada para null sem perder a saúde', () => {
    const hostile = { status: 0 };
    Object.defineProperty(hostile, 'ping', { get() { throw new Error('boom-ping'); } });
    const h = evaluateGatewayHealth(fakeClient({ shards: [hostile] }));
    assert.equal(h.operational, true);
    assert.equal(h.pingMs, null);
});

test('R3: values() que lanca no meio da iteracao degrada para unknown', () => {
    const evil = {
        isReady: () => true,
        ws: {
            ping: 5,
            shards: {
                values() {
                    const it = [shard(0)][Symbol.iterator]();
                    return { next() { const v = it.next(); if (!v.done) throw new Error('boom-values'); return v; } };
                },
            },
        },
    };
    const h = evaluateGatewayHealth(evil);
    assert.equal(h.level, 'unknown');
    assert.equal(h.operational, false);
});
