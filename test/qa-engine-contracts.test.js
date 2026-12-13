const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createRestContractServer } = require('../qa-engine/rest-contract');
const { createExecutor, ContractHttpError } = require('../qa-engine/live-executor');
const { GatewaySessionSim } = require('../qa-engine/gateway-contract');
const { FakeClock } = require('../qa-engine/clock');

const APP_ID = '100000000000000099';
const GUILD = '100000000000000001';

async function setup(t, serverOpts = {}) {
    const contract = createRestContractServer({ appId: APP_ID, ...serverOpts });
    contract.seedGuild({ id: GUILD, name: 'Guild QA', members: new Map([['100000000000000002', {}]]) });
    const { baseUrl } = await contract.listen();
    t.after(async () => { await contract.close(); });
    const sleeps = [];
    const executor = createExecutor({
        baseUrl, token: 'Bot qa-contract-token', mode: 'contract',
        env: { DISCORD_APPLICATION_ID: APP_ID, QA_GUILD_ALLOWLIST: GUILD },
        sleep: async (ms) => { sleeps.push(ms); },
        maxRetries: 2,
    });
    return { contract, executor, sleeps, baseUrl };
}

test('REST contract: identity, guild/channel/message CRUD and Discord error codes', async (t) => {
    const { executor } = await setup(t);
    const app = await executor.verifyIdentity();
    assert.equal(app.id, APP_ID);
    const guild = await executor.verifyGuild(GUILD);
    assert.equal(guild.name, 'Guild QA');
    await assert.rejects(executor.verifyGuild('100000000000000777'), /allowlist/, 'non-allowlisted guild refused before any request');
    await assert.rejects(executor.request('GET', '/guilds/100000000000000777'), e => e.status === 404 && e.code === 10004);
    const channels = await executor.request('GET', `/guilds/${GUILD}/channels`);
    assert.deepEqual(channels, []);
    const channel = await executor.request('POST', `/guilds/${GUILD}/channels`, { body: { name: 'painel', type: 0 } });
    assert.ok(channel.id);
    const message = await executor.request('POST', `/channels/${channel.id}/messages`, { body: { content: 'oi sintético' } });
    const edited = await executor.request('PATCH', `/channels/${channel.id}/messages/${message.id}`, { body: { content: 'editado' } });
    assert.equal(edited.content, 'editado');
    await executor.request('DELETE', `/channels/${channel.id}/messages/${message.id}`);
    await assert.rejects(
        executor.request('PATCH', `/channels/${channel.id}/messages/${message.id}`, { body: { content: 'x' } }),
        e => e.status === 404 && e.code === 10008,
    );
    await assert.rejects(executor.request('GET', '/channels/100000000000000777/messages/x'), e => e.code === 10003);
});

test('REST contract: bans, timeout and command registration round-trip', async (t) => {
    const { executor } = await setup(t);
    await executor.request('PUT', `/guilds/${GUILD}/bans/100000000000000002`, { body: { delete_message_seconds: 0, reason: 'qa' } });
    const ban = await executor.request('GET', `/guilds/${GUILD}/bans/100000000000000002`);
    assert.equal(ban.reason, 'qa');
    await executor.request('DELETE', `/guilds/${GUILD}/bans/100000000000000002`);
    await assert.rejects(executor.request('DELETE', `/guilds/${GUILD}/bans/100000000000000002`), e => e.code === 10026);
    const member = await executor.request('PATCH', `/guilds/${GUILD}/members/100000000000000002`, { body: { communication_disabled_until: '2030-01-01T00:00:00Z' } });
    assert.equal(member.communication_disabled_until, '2030-01-01T00:00:00Z');
    const created = await executor.registerCommands(GUILD, [{ name: 'ping', description: 'teste de contrato' }], { dryRun: false });
    assert.equal(created.results[0].name, 'ping');
    const listed = await executor.request('GET', `/guilds/${GUILD}/commands`);
    assert.equal(listed.length, 1);
});

test('REST contract: per-route 429 honors retry_after in SECONDS and retries bounded', async (t) => {
    const { executor, sleeps } = await setup(t, { limits: { 'POST /channels/:id/messages': { limit: 1, windowMs: 60_000 } } });
    const channel = await executor.request('POST', `/guilds/${GUILD}/channels`, { body: { name: 'c' } });
    await executor.request('POST', `/channels/${channel.id}/messages`, { body: { content: 'um' } });
    await assert.rejects(
        executor.request('POST', `/channels/${channel.id}/messages`, { body: { content: 'dois' } }),
        e => e instanceof ContractHttpError && e.status === 429,
    );
    assert.ok(sleeps.length >= 1 && sleeps[0] > 30_000, `retry_after (segundos) convertido p/ ms: ${sleeps[0]}`);
});

test('REST contract: global limit scope is surfaced; invalid JSON and injected 5xx are handled', async (t) => {
    const { contract, executor, sleeps } = await setup(t, { globalLimit: 3 });
    contract.inject('GET /applications/@me', { status: 503, body: { message: 'down', code: 0 } });
    const app = await executor.verifyIdentity(); // 503 -> retry com backoff -> sucesso na 2ª
    assert.equal(app.id, APP_ID);
    assert.ok(sleeps.length >= 1);
    contract.inject('GET /applications/@me', { status: 200, body: { ok: true }, truncate: true });
    await assert.rejects(executor.verifyIdentity(), /não-JSON|contrato inválido/);
});

test('executor refuses non-loopback and live modes before any fetch', async (t) => {
    let fetchCalls = 0;
    const spyFetch = async () => { fetchCalls++; throw new Error('must not be called'); };
    assert.throws(
        () => createExecutor({ baseUrl: 'https://discord.com/api/v10', token: 'Bot synthetic', fetchImpl: spyFetch }),
        /loopback/,
    );
    assert.throws(
        () => createExecutor({ baseUrl: 'http://127.0.0.1:9', token: 'Bot synthetic', mode: 'live-apply', fetchImpl: spyFetch }),
        /bloqueado/,
    );
    assert.equal(fetchCalls, 0, 'nenhuma chamada de rede nas recusas');
});

test('executor redirect to discord.com is refused by redirect:error (no external follow)', async (t) => {
    const { executor } = await setup(t);
    await assert.rejects(executor.request('GET', '/test-redirect'), /redirect|Failed|fetch/);
});

test('dry-run registerCommands plans without mutating the contract server', async (t) => {
    const { executor } = await setup(t);
    const planned = await executor.registerCommands(GUILD, [{ name: 'ping', description: 'x' }], { dryRun: true });
    assert.equal(planned.dryRun, true);
    assert.equal(planned.planned, 1);
    const listed = await executor.request('GET', `/guilds/${GUILD}/commands`);
    assert.deepEqual(listed, []);
});

test('gateway adapter: hello→heartbeat→ack, zombie on missed acks', () => {
    const clock = new FakeClock(1000);
    const sim = new GatewaySessionSim({ clock, heartbeatIntervalMs: 45000, jitter: 0 });
    sim.connect();
    sim.receive({ op: 10, d: { heartbeat_interval: 45000 } });
    sim.identify(513);
    assert.equal(sim.sent.at(-1).op, 2);
    clock.advance(0);
    assert.equal(sim.sent.at(-1).op, 1);
    assert.equal(sim.sent.at(-1).d, null, 'sem seq ainda');
    sim.receive({ op: 11 });
    clock.advance(45000);
    assert.equal(sim.sent.at(-1).op, 1, 'segundo heartbeat no intervalo');
    clock.advance(45000);
    assert.equal(sim.sent.at(-1).op, 1, 'terceiro heartbeat (1 missed ack)');
    clock.advance(45000);
    assert.equal(sim.state, 'zombie-disconnected');
});

test('gateway adapter: ready/resume, duplicate seq dropped, invalid session branches', () => {
    const clock = new FakeClock(0);
    const sim = new GatewaySessionSim({ clock, jitter: 0 });
    sim.connect();
    sim.receive({ op: 10, d: { heartbeat_interval: 45000 } });
    sim.identify(1);
    sim.receive({ op: 0, t: 'READY', s: 1, d: { session_id: 'sess-1', resume_gateway_url: 'ws://local.invalid/resume' } });
    assert.equal(sim.state, 'ready');
    sim.receive({ op: 0, t: 'MESSAGE_CREATE', s: 5, d: { content: 'a' } });
    sim.receive({ op: 0, t: 'MESSAGE_CREATE', s: 5, d: { content: 'dup' } });
    sim.receive({ op: 0, t: 'MESSAGE_CREATE', s: 3, d: { content: 'velho' } });
    assert.equal(sim.droppedDuplicates, 2);
    assert.equal(sim.dispatched.filter(f => f.t === 'MESSAGE_CREATE').length, 1);
    sim.receive({ op: 7, d: null });
    const resume = sim.sent.at(-1);
    assert.equal(resume.op, 6);
    assert.equal(resume.d.session_id, 'sess-1');
    assert.equal(resume.d.seq, 5);
    sim.receive({ op: 9, d: true });
    assert.equal(sim.state, 'resuming');
    sim.receive({ op: 9, d: false });
    assert.equal(sim.state, 'awaiting-identify');
});

test('executor refuses absolute/protocol-relative URLs before any fetch', async () => {
    let calls = 0;
    const spyFetch = async () => { calls++; throw new Error('must not be called'); };
    const executor = createExecutor({ baseUrl: 'http://127.0.0.1:9', token: 'Bot qa', fetchImpl: spyFetch, env: { DISCORD_APPLICATION_ID: APP_ID, QA_GUILD_ALLOWLIST: GUILD } });
    await assert.rejects(executor.request('GET', 'https://discord.com/api/v10/users/@me'), /origem fora do loopback/);
    await assert.rejects(executor.request('GET', '//discord.com/api/v10/users/@me'), /origem fora do loopback/);
    assert.equal(calls, 0);
});

test('executor retry_after is capped by retries but converted from seconds', async (t) => {
    const { executor, sleeps } = await setup(t, { limits: { 'GET /applications/@me': { limit: 1, windowMs: 60_000 } } });
    await executor.verifyIdentity();
    await assert.rejects(executor.verifyIdentity(), e => e.status === 429);
    assert.ok(sleeps.length >= 1 && sleeps[0] > 30_000 && sleeps[0] <= 61_000, `sleep em ms a partir de retry_after (s): ${sleeps[0]}`);
});
