// Regressão discord.js #11640 + remediação F-01/F-02/F-05/F-08 (offline).
// Gateway falso em loopback (ws, REST stubado somente neste processo):
// prova destroy normal, destroy pendente no handshake, cancelamento
// forçado REAL (manager primeiro, terminate depois, quiescência
// verificada), peer que ignora o close frame, multi-shard e rejeições.
// Nenhum token real; nenhuma rede externa.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { WebSocketServer } = require('ws');
const { Client, GatewayIntentBits } = require('discord.js');
const { createShutdown, destroyClientBounded, isStopping, resetLifecycleForTests } = require('../dist/core/lifecycle');
const { createStore } = require('../dist/core/store');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const GUILD_INTENTS = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent];

async function startFakeGateway({ readyDelayMs = 60000, pauseAfterIdentify = false } = {}) {
    const state = {
        connections: 0, sockets: new Set(), identified: false,
        identifyIntents: null, identifyWaiters: [],
        loginReadySent: false,
    };
    const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
    await new Promise(r => wss.on('listening', r));
    const port = wss.address().port;
    const sendReady = (ws, shardId, shardCount) => {
        state.loginReadySent = true;
        ws.send(JSON.stringify({
            op: 0, t: 'READY',
            d: {
                v: 10, session_id: 'fake-session', resume_gateway_url: `ws://127.0.0.1:${port}`,
                application: { id: '1581726491891204170', flags: 0 },
                user: { id: '1581726491891204170', username: 'fake', discriminator: '0', avatar: null, bot: true },
                guilds: [], ...(shardCount > 1 ? { shard: [shardId, shardCount] } : {}),
            },
        }));
    };
    state.broadcastDispatch = () => { for (const s of state.sockets) state.sendDispatch(s); };
    state.sendDispatch = (ws) => {
        try {
            ws.send(JSON.stringify({
                op: 0, t: 'MESSAGE_CREATE',
                d: {
                    id: '1999999999999999999', channel_id: '1888888888888888888', guild_id: '1777777777777777777',
                    content: 'sintetico pos-stop', timestamp: Date.now(), edited_timestamp: null, tts: false, mention_everyone: false,
                    mentions: [], mention_roles: [], attachments: [], embeds: [], reactions: [],
                    author: { id: '1666666666666666666', username: 'fakeuser', discriminator: '0', avatar: null, bot: false },
                },
            }));
        } catch { /* socket fechado */ }
    };
    wss.on('connection', (ws) => {
        state.connections++;
        state.sockets.add(ws);
        ws.on('close', () => state.sockets.delete(ws));
        ws.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 60000 } }));
        ws.on('message', (data) => {
            let msg;
            try { msg = JSON.parse(String(data)); } catch { return; }
            if (msg.op === 2) {
                state.identified = true;
                state.identifyIntents = msg.d.intents;
                for (const r of state.identifyWaiters.splice(0)) r();
                if (pauseAfterIdentify) { try { ws.pause(); } catch { /* ok */ } return; }
                if (readyDelayMs !== Infinity) {
                    setTimeout(() => { try { sendReady(ws, 0, 1); } catch { /* fechado */ } }, readyDelayMs);
                }
            }
        });
    });
    state.whenIdentified = () => state.identified
        ? Promise.resolve()
        : new Promise(r => state.identifyWaiters.push(r));
    return { wss, port, state };
}

function fakeClient(port, { shards, waitGuildTimeout } = {}) {
    const client = new Client({
        intents: GUILD_INTENTS,
        ...(shards ? { shards } : {}),
        ...(waitGuildTimeout ? { waitGuildTimeout } : {}),
    });
    client.rest.get = async (route) => {
        if (String(route).includes('gateway')) {
            return {
                url: `ws://127.0.0.1:${port}`, shards: shards ? shards.length : 1,
                session_start_limit: { total: 1000, remaining: 999, reset_after: 0, max_concurrency: 1 },
            };
        }
        throw new Error('rest inesperada no teste offline');
    };
    client.on('error', () => {});
    return client;
}

async function cleanup(client, gw) {
    try { for (const s of gw.state.sockets) { try { s.resume(); } catch { /* ok */ } s.terminate(); } } catch { /* ok */ }
    try { for (const shard of client.ws?.shards?.values?.() || []) shard.ws?.terminate?.(); } catch { /* ok */ }
    await Promise.race([client.destroy().catch(() => {}), sleep(1200)]);
    try { await Promise.race([client.ws?._ws?.destroy({ code: 1000 }).catch(() => {}), sleep(800)]); } catch { /* ok */ }
    try { for (const inner of client.ws?._ws?.strategy?.shards?.values?.() || []) inner.connection?.terminate?.(); } catch { /* ok */ }
    await Promise.race([new Promise(r => gw.wss.close(r)), sleep(1200)]);
    try { for (const c of gw.wss.clients) c.terminate(); } catch { /* ok */ }
}

test('IDENTIFY carrega a bitmask 33281 e o login chega a READY', { timeout: 20000 }, async () => {
    const gw = await startFakeGateway({ readyDelayMs: 300 });
    const client = fakeClient(gw.port);
    try {
        await client.login('synthetic.fake.token');
        assert.equal(gw.state.identifyIntents, 33281);
        assert.equal(client.isReady(), true);
    } finally { await cleanup(client, gw); }
});

test('destroy normal (READY recebido) resolve sem força e sem reconexão', { timeout: 20000 }, async () => {
    const gw = await startFakeGateway({ readyDelayMs: 300 });
    const client = fakeClient(gw.port);
    try {
        await client.login('synthetic.fake.token');
        const t0 = Date.now();
        const result = await destroyClientBounded(client, { timeoutMs: 3000, forceMs: 1000 });
        assert.equal(result.forced, false);
        assert.equal(result.error, undefined);
        assert.ok(Date.now() - t0 < 3000);
        const atEnd = gw.state.connections;
        await sleep(1500);
        assert.equal(gw.state.connections, atEnd, 'nenhuma reconexão após destroy concluído');
        assert.equal(gw.wss.clients.size, 0, 'servidor sem sockets abertos');
    } finally { await cleanup(client, gw); }
});

test('handshake travado: race expira, força cancela de fato, sem reconexão/eventos após o retorno', { timeout: 60000 }, async () => {
    resetLifecycleForTests();
    const gw = await startFakeGateway({ readyDelayMs: 3000 });
    const client = fakeClient(gw.port);
    let messagesProcessed = 0;
    client.on('messageCreate', () => { messagesProcessed++; });
    const store = createStore(':memory:');
    store.raw.prepare('CREATE TABLE IF NOT EXISTS probe (id INTEGER)').run();
    const order = [];
    let forcedResult = null;
    let connectionsAtForceEnd = null;
    try {
        const login = client.login('synthetic.fake.token').then(() => 'ok').catch(() => 'err');
        await gw.state.whenIdentified();
        // Servidor despachará READY+MESSAGE_CREATE depois do início do stop:
        // se o cliente sobreviver ao cancelamento, o evento seria processado.
        const firstSocket = [...gw.state.sockets][0];
        setTimeout(() => { try { firstSocket.send(JSON.stringify({ op: 0, t: 'READY', d: { v: 10, session_id: 'f', resume_gateway_url: `ws://127.0.0.1:${gw.port}`, application: { id: '1581726491891204170', flags: 0 }, user: { id: '1581726491891204170', username: 'fake', discriminator: '0', avatar: null, bot: true }, guilds: [] } })); gw.state.broadcastDispatch(); } catch { /* fechado */ } }, 2500);
        const stop = createShutdown({
            stopJobs: async () => { order.push('jobs'); },
            destroyClient: async () => {
                order.push('destroy-start');
                forcedResult = await destroyClientBounded(client, { timeoutMs: 700, forceMs: 1000 });
                connectionsAtForceEnd = gw.state.connections;
                order.push('destroy-end');
            },
            closeStore: () => { order.push('close'); store.raw.close(); },
            releaseLock: () => { order.push('release'); },
            drainTimeoutMs: 500,
            budgetMs: 8000,
        });
        const t0 = Date.now();
        await stop();
        assert.ok(Date.now() - t0 < 6000, 'shutdown limitado pelo orçamento');
        assert.deepEqual(order, ['jobs', 'destroy-start', 'destroy-end', 'close', 'release'],
            'lock só libera depois do cancelamento forçado e do fechamento do SQLite');
        assert.equal(forcedResult.forced, true);
        assert.equal(forcedResult.error, undefined, 'força verificável concluiu sem erro');
        assert.equal(isStopping(), true);
        assert.throws(() => store.raw.prepare('SELECT 1').get(), 'SQLite não é utilizável após o close');
        await sleep(3000); // janela do READY/dispatch tardios do servidor
        assert.equal(messagesProcessed, 0, 'nenhum evento processado após isStopping/destroy');
        assert.equal(gw.state.connections, connectionsAtForceEnd, 'nenhuma nova conexão após o cancelamento forçado');
        assert.equal(gw.wss.clients.size, 0, 'nenhum socket aberto no servidor');
        assert.equal(client.isReady(), false);
        await Promise.race([login, sleep(1000)]);
    } finally {
        resetLifecycleForTests();
        await cleanup(client, gw);
    }
});

test('peer que ignora o close frame: força termina o socket e o helper retorna dentro do teto', { timeout: 30000 }, async () => {
    resetLifecycleForTests();
    const gw = await startFakeGateway({ readyDelayMs: Infinity, pauseAfterIdentify: true });
    const client = fakeClient(gw.port);
    try {
        const login = client.login('synthetic.fake.token').then(() => 'ok').catch(() => 'err');
        await gw.state.whenIdentified();
        const t0 = Date.now();
        const result = await destroyClientBounded(client, { timeoutMs: 700, forceMs: 1000 });
        assert.ok(Date.now() - t0 < 5000, `retornou em ${Date.now() - t0}ms`);
        assert.equal(result.forced, true);
        const inners = [...(client.ws._ws?.strategy?.shards?.values?.() || [])];
        assert.ok(inners.every(i => i.connection?.readyState === 3 || i.connection == null),
            `sockets internos fechados (readyStates=${inners.map(i => i.connection?.readyState)})`);
        const atEnd = gw.state.connections;
        await sleep(1500);
        assert.equal(gw.state.connections, atEnd, 'sem novas conexões após o retorno forçado');
        await Promise.race([login, sleep(800)]);
    } finally {
        resetLifecycleForTests();
        await cleanup(client, gw);
    }
});

test('multi-shard: força encerra os dois shards sem novas conexões', { timeout: 30000 }, async () => {
    const gw = await startFakeGateway({ readyDelayMs: Infinity });
    const client = fakeClient(gw.port, { shards: [0, 1] });
    try {
        const login = client.login('synthetic.fake.token').then(() => 'ok').catch(() => 'err');
        await gw.state.whenIdentified();
        for (let i = 0; i < 40 && gw.state.connections < 2; i++) await sleep(100);
        assert.equal(gw.state.connections, 2, 'os dois shards conectaram antes da força');
        const result = await destroyClientBounded(client, { timeoutMs: 700, forceMs: 1200 });
        assert.equal(result.forced, true);
        const atEnd = gw.state.connections;
        await sleep(2000);
        assert.equal(gw.state.connections, atEnd, 'nenhuma conexão nova após a força em multi-shard');
        assert.equal(client.isReady(), false);
        await Promise.race([login, sleep(800)]);
    } finally { await cleanup(client, gw); }
});

test('unitário: rejeição de destroy entra na força e preserva a causa; manager ausente é erro visível', { timeout: 20000 }, async () => {
    const sentinel = new Error('falha-sintetica-destroy');
    const mkInner = () => ({
        connection: { readyState: 1, terminate() { this.readyState = 3; } },
        async destroy() { this.connection.readyState = 3; },
    });
    const mkClient = ({ destroyImpl, withManager = true }) => {
        const inner = mkInner();
        const calls = { managerDestroy: 0 };
        const client = {
            destroy: destroyImpl,
            ws: {
                destroyed: false,
                shards: new Map([[0, { status: 1, ping: -1 }]]),
                ...(withManager ? { _ws: { destroy: async () => { calls.managerDestroy++; inner.connection.readyState = 3; }, strategy: { shards: new Map([[0, inner]]) } } } : {}),
            },
        };
        return { client, inner, calls };
    };

    { // resolve normal: sem força
        const { client } = mkClient({ destroyImpl: async () => {} });
        const r = await destroyClientBounded(client, { timeoutMs: 300, forceMs: 300 });
        assert.equal(r.forced, false);
        assert.equal(r.error, undefined);
    }
    { // rejeita imediatamente: força + erro preservado
        const { client, calls } = mkClient({ destroyImpl: async () => { throw sentinel; } });
        const r = await destroyClientBounded(client, { timeoutMs: 1000, forceMs: 500 });
        assert.equal(r.forced, true);
        assert.equal(r.error, sentinel);
        assert.equal(calls.managerDestroy, 1, 'manager destroy acionado após rejeição');
    }
    { // rejeita após o timeout: força + causa preservada
        const { client } = mkClient({
            destroyImpl: async () => { await sleep(300); throw sentinel; },
        });
        const r = await destroyClientBounded(client, { timeoutMs: 100, forceMs: 500 });
        assert.equal(r.forced, true);
        assert.equal(r.error, sentinel);
    }
    { // nunca resolve, sem manager: erro visível, nunca sucesso silencioso
        const { client } = mkClient({ destroyImpl: () => new Promise(() => {}), withManager: false });
        const r = await destroyClientBounded(client, { timeoutMs: 150, forceMs: 200 });
        assert.equal(r.forced, true);
        assert.match(String(r.error?.message || ''), /indisponivel|cancelamento/i);
    }
});

test('orçamento global: fases lentas respeitam o deadline único e close/release ainda ocorrem', { timeout: 20000 }, async () => {
    resetLifecycleForTests();
    const order = [];
    let remainingSeen = null;
    try {
        const stop = createShutdown({
            stopJobs: () => new Promise(() => {}), // nunca resolve
            drainTimeoutMs: 60_000,
            budgetMs: 1200,
            destroyClient: async (remainingMs) => {
                order.push('destroy');
                remainingSeen = remainingMs();
                assert.ok(remainingSeen >= 0 && remainingSeen < 1200, `restante dentro do orçamento: ${remainingSeen}ms`);
            },
            closeStore: () => { order.push('close'); },
            releaseLock: () => { order.push('release'); },
        });
        const t0 = Date.now();
        await stop();
        assert.ok(Date.now() - t0 < 3000, `concluiu em ${Date.now() - t0}ms apesar de stopJobs travado`);
        assert.deepEqual(order, ['destroy', 'close', 'release']);
    } finally { resetLifecycleForTests(); }
});

test('R2: subprocesso sem outros handles completa o shutdown (timers referenciados mantêm o loop)', { timeout: 30000 }, async () => {
    // Regressão do cancelamento em CI 22.18.0: stopJobs nunca resolve e não
    // detém handle algum; se os timers de race forem unref, o event loop
    // esvazia e o processo sai ANTES de close/release. Aqui o filho deve
    // imprimir close/release/done e sair por conclusão, não por drenagem.
    const { spawnSync } = require('node:child_process');
    const { join } = require('node:path');
    const script = `
        const { createShutdown } = require(${JSON.stringify(join(__dirname, '..', 'dist', 'core', 'lifecycle.js'))});
        const stop = createShutdown({
            budgetMs: 1200,
            drainTimeoutMs: 60000,
            stopJobs: () => new Promise(() => {}),
            destroyClient: async () => {},
            closeStore: () => console.log('close'),
            releaseLock: () => console.log('release'),
        });
        stop().then(() => console.log('done'));
    `;
    const child = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 15000 });
    assert.equal(child.status, 0, child.stderr?.slice(0, 200));
    assert.match(child.stdout, /close/);
    assert.match(child.stdout, /release/);
    assert.match(child.stdout, /done/);
});
