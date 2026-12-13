const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync, existsSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { FakeClock } = require('../qa-engine/clock');
const { evaluatePreflight, assertRealModeAuthorized, assertBotIdentity, assertGuildAllowed } = require('../qa-engine/preflight');
const { buildTwoGuildWorld } = require('../qa-engine/fixtures');
const { Simulator } = require('../qa-engine/simulator');
const { runScenarios, writeReport } = require('../qa-engine/runner');
const { SYNTHETIC_SCENARIOS, createScenarioContext, allIntScenarios, INT_CLASSIFICATIONS } = require('../qa-engine/scenarios');
const { createStore } = require('../dist/core/store');

test('preflight: offline is the default and refuses hidden real-mode paths', () => {
    const offline = evaluatePreflight({});
    assert.equal(offline.ok, true);
    assert.equal(offline.dryRun, true);
    const withToken = evaluatePreflight({ DISCORD_TOKEN: 'synthetic-value-never-printed' });
    assert.equal(withToken.ok, false);
    assert.match(withToken.issues.join(' '), /offline/);
    const realNoAuth = evaluatePreflight({ QA_MODE: 'real', QA_GUILD_ALLOWLIST: '100000000000000001' });
    assert.equal(realNoAuth.ok, false);
    assert.throws(() => assertRealModeAuthorized({ QA_MODE: 'real' }), /não autorizado/);
    const adminShortcut = evaluatePreflight({
        QA_MODE: 'real', QA_AUTHORIZED: '1', QA_GUILD_ALLOWLIST: '100000000000000001',
        DISCORD_APPLICATION_ID: '100000000000000099', QA_BOT_ADMINISTRATOR: '1',
    });
    assert.equal(adminShortcut.ok, false);
    assert.match(adminShortcut.issues.join(' '), /Administrator/);
    const badDir = evaluatePreflight({ QA_DATA_DIR: '/home/someone/prod-data' });
    assert.equal(badDir.ok, false);
});

test('preflight: identity and allowlist guards for a future real run', () => {
    const env = { QA_MODE: 'real', QA_AUTHORIZED: '1', QA_GUILD_ALLOWLIST: '100000000000000001,100000000000000002', DISCORD_APPLICATION_ID: '100000000000000099' };
    assert.equal(evaluatePreflight(env).ok, true);
    assert.equal(assertBotIdentity('100000000000000099', env), true);
    assert.throws(() => assertBotIdentity('999999999999999999', env), /Identidade/);
    assert.equal(assertGuildAllowed('100000000000000002', env), true);
    assert.throws(() => assertGuildAllowed('100000000000000777', env), /allowlist/);
});

test('simulator is deterministic: same construction yields the same ids and order', () => {
    const build = () => {
        const world = buildTwoGuildWorld({ intents: ['Guilds'] });
        return {
            guilds: [world.guildA.guild.id, world.guildB.guild.id],
            supportRole: world.guildA.roles.supportRole.id,
            member: world.guildA.members.member.id,
            channels: [...world.guildA.guild.channels.keys()],
        };
    };
    assert.deepEqual(build(), build());
});

test('fake clock fires timers in due order and only on advance', () => {
    const clock = new FakeClock(1000);
    const fired = [];
    clock.setTimeout(() => fired.push('late'), 50);
    clock.setTimeout(() => fired.push('early'), 10);
    assert.deepEqual(fired, []);
    clock.advance(10);
    assert.deepEqual(fired, ['early']);
    clock.advance(100);
    assert.deepEqual(fired, ['early', 'late']);
    assert.equal(clock.now(), 1110);
});

test('contract: all registered commands respect Discord payload limits', () => {
    const db = createStore(':memory:');
    const dbPath = require.resolve('../dist/core/database');
    const configPath = require.resolve('../dist/core/config');
    const prevDb = require.cache[dbPath]?.exports;
    const prevConfig = require.cache[configPath]?.exports;
    require.cache[configPath] = { exports: { embedColor: '#102C30', emoji: '🌀', token: 'synthetic', forGuild: () => ({ tickets: { supportRoleId: 's', categories: ['Suporte'] }, modules: {}, logs: { enabled: false }, sugestoes: {}, tempban: { defaultDays: 7, maxDays: 30 } }) } };
    require.cache[dbPath] = { exports: db };
    try {
        const { loadCommands } = require('../dist/core/loader');
        const client = {};
        loadCommands(client);
        assert.equal(client.commands.size, 39, `expected exactly 39 commands, got ${client.commands.size}`);
        const problems = [];
        const walkOptions = (commandName, options, pathLabel) => {
            if ((options || []).length > 25) problems.push(`${commandName}${pathLabel}: >25 opções no nível`);
            for (const opt of options || []) {
                if (!/^[a-z0-9_-]{1,32}$/.test(opt.name || '')) problems.push(`${commandName}${pathLabel}.${opt.name}: nome de opção inválido`);
                if (!opt.description || opt.description.length > 100) problems.push(`${commandName}${pathLabel}.${opt.name}: descrição vazia/>100`);
                if ((opt.choices || []).length > 25) problems.push(`${commandName}${pathLabel}.${opt.name}: >25 choices`);
                for (const choice of opt.choices || []) {
                    if (String(choice.value).length > 100) problems.push(`${commandName}${pathLabel}.${opt.name}: choice value >100`);
                }
                if (opt.options) walkOptions(commandName, opt.options, `${pathLabel}.${opt.name}`);
            }
        };
        const seen = new Set();
        for (const cmd of client.commands.values()) {
            const json = cmd.data.toJSON();
            if (seen.has(json.name)) problems.push(`${json.name}: comando duplicado`);
            seen.add(json.name);
            if (!/^[a-z0-9_-]{1,32}$/.test(json.name)) problems.push(`${json.name}: nome inválido`);
            if (!json.description || json.description.length > 100) problems.push(`${json.name}: descrição vazia/>100`);
            walkOptions(json.name, json.options, '');
        }
        assert.deepEqual(problems, []);
    } finally {
        if (prevDb) require.cache[dbPath] = { exports: prevDb }; else delete require.cache[dbPath];
        if (prevConfig) require.cache[configPath] = { exports: prevConfig }; else delete require.cache[configPath];
        db.raw.close();
    }
});

test('runner executes synthetic scenarios with honest accounting', async () => {
    const ctx = createScenarioContext();
    try {
        const report = await runScenarios(SYNTHETIC_SCENARIOS, ctx);
        const failures = report.results.filter(r => r.status === 'FAIL');
        assert.deepEqual(failures.map(r => `${r.id}: ${r.observed}`), []);
        assert.ok(report.results.every(r => r.status === 'PASS'));
        const mixed = await runScenarios([
            { id: 'T-PASS', classification: 'synthetic', run: async () => ({ observed: 'ok' }) },
            { id: 'T-FAIL', classification: 'synthetic', run: async () => { throw new Error('synthetic failure'); } },
            { id: 'T-SKIP', classification: 'synthetic', status: 'SKIPPED', observed: 'pulando de propósito' },
            { id: 'T-BLOCK', classification: 'real-automatable', status: 'BLOCKED', observed: 'sem ambiente' },
            { id: 'T-NOTRUN', classification: 'real-automatable', status: 'NOT_RUN', observed: 'preparado' },
        ], {});
        assert.deepEqual(
            Object.fromEntries(mixed.results.map(r => [r.id, r.status])),
            { 'T-PASS': 'PASS', 'T-FAIL': 'FAIL', 'T-SKIP': 'SKIPPED', 'T-BLOCK': 'BLOCKED', 'T-NOTRUN': 'NOT_RUN' },
        );
        assert.equal(mixed.counts.FAIL, 1);
    } finally {
        ctx.store.raw.close();
    }
});

test('full INT matrix: 50 scenarios classified, synthetic executors pass, real ones NOT_RUN', async () => {
    const ctx = createScenarioContext();
    try {
        const all = allIntScenarios();
        assert.equal(all.length, 50);
        assert.equal(Object.keys(INT_CLASSIFICATIONS).length, 50);
        const report = await runScenarios(all, ctx);
        const byId = Object.fromEntries(report.results.map(r => [r.id, r]));
        for (const s of SYNTHETIC_SCENARIOS.filter(s => s.id.startsWith('INT-'))) assert.equal(byId[s.id].status, 'PASS', `${s.id}: ${byId[s.id].observed}`);
        for (const [id, cls] of Object.entries(INT_CLASSIFICATIONS)) {
            if (cls === 'real-automatable') assert.equal(byId[id].status, 'NOT_RUN', id);
            assert.equal(byId[id].classification, cls, id);
        }
        // INT-41 corrigido: guild sem o bot é ausência verificável, não "execução cross-guild".
        assert.equal(INT_CLASSIFICATIONS['INT-41'], 'real-automatable');
    } finally {
        ctx.store.raw.close();
    }
});

test('report writer persists 0600 JSON evidence locally', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'qa-engine-report-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const { writeReport, runScenarios } = require('../qa-engine/runner');
    const { statSync, writeFileSync, chmodSync } = require('node:fs');
    const report = await runScenarios([{ id: 'T-1', classification: 'synthetic', run: async () => ({ observed: 'evidência sintética' }) }], {});
    const file = join(dir, 'report.json');
    writeReport(report, file);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    // Arquivo pré-existente frouxo é apertado na reescrita.
    chmodSync(file, 0o644);
    writeReport(report, file);
    assert.equal(statSync(file).mode & 0o777, 0o600);
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(parsed.counts.PASS, 1);
});

test('simulator failure injection affects only the targeted call', async () => {
    const sim = new Simulator({ intents: ['Guilds'] });
    const { buildTwoGuildWorld: build } = require('../qa-engine/fixtures');
    const world = build({ intents: ['Guilds'] });
    const guild = world.guildA.guild;
    world.sim.failNext(`${guild.id}.dm`, Object.assign(new Error('Cannot send messages'), { code: 50007 }));
    await assert.rejects(world.guildA.members.member.send({ content: 'oi' }), /Cannot send/);
    await world.guildA.members.member.send({ content: 'oi de novo' });
    assert.equal(world.guildA.members.member.actions.length, 1);
});

test('runner refuses fabricated PASS and undefined returns', async () => {
    const report = await runScenarios([
        { id: 'FAB-1', classification: 'synthetic', status: 'PASS', observed: 'confia' },
        { id: 'FAB-2', classification: 'synthetic', run: async () => undefined },
        { id: 'FAB-3', classification: 'synthetic', run: async () => ({ status: 'garbage', observed: 'x' }) },
        { id: 'FAB-4', classification: 'bogus-class', run: async () => ({ observed: 'x' }) },
    ], {});
    assert.deepEqual(report.results.map(r => r.status), ['FAIL', 'FAIL', 'FAIL', 'FAIL']);
});

test('simulator members have unique ids and a populated cache', () => {
    const world = buildTwoGuildWorld({ intents: ['Guilds'] });
    const members = world.guildA.guild.members;
    assert.equal(members.size, 8);
    assert.equal(members.cache.size, 8);
    assert.equal(world.guildA.guild.ownerId, world.guildA.members.owner.id);
    assert.equal(world.guildA.guild.members.me.id, world.botId);
    assert.ok(world.guildA.members.admin.id !== world.guildA.members.member.id);
    for (const m of world.guildA.guild.members.values()) {
        assert.equal(m.user.id, m.id, `user.id diverge de member.id para ${m.user.username}`);
    }
});

test('cleanup leaves unregistered (external) resources untouched', async () => {
    const world = buildTwoGuildWorld({ intents: ['Guilds'] });
    const { FakeChannel } = require('../qa-engine/simulator');
    const external = new FakeChannel(world.sim, world.guildA.guild, { name: 'canal-externo' });
    world.guildB.guild.channels.set('external-1', external);
    const { executeCleanup } = require('../qa-engine/cleanup');
    const done = executeCleanup(world.sim, { authorize: true });
    assert.ok(done.removed >= 1);
    assert.equal(external.deleted, false);
    assert.equal(world.guildB.guild.channels.has('external-1'), true, 'external resource preserved');
});
