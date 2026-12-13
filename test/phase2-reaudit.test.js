const assert = require('node:assert/strict');
const { test, after } = require('node:test');
// Keepalive de harness: timers de drain/scheduler do produto são unref()
// (correto em produção). Em isolamento por processo (Node 22, sem
// --test-isolation=none) a event loop esvaziava e o runner cancelava os
// testes com promessas pendentes. Um handle ref'd mantém o loop do arquivo.
const keepalive = setInterval(() => {}, 250);
after(() => clearInterval(keepalive));

const { mkdtempSync, rmSync, readFileSync, existsSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { ChannelType } = require('discord.js');
const { createStore, schemaVersion } = require('../dist/core/store');
const { createJobRunner } = require('../dist/core/job-runner');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-p2-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}
function inject(mocks) {
    for (const [name, exports] of Object.entries(mocks)) require.cache[require.resolve(name)] = { exports };
    return () => { for (const name of Object.keys(mocks)) delete require.cache[require.resolve(name)]; };
}
function fresh(path) { delete require.cache[require.resolve(path)]; }

test('V4-F1-01: softban recovery settles with a distinct outcome via the runner', async () => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db });
    fresh('../dist/core/scheduler');
    try {
        const { perform } = require('../dist/core/scheduler');
        let unbans = 0;
        const guild = {
            available: true,
            bans: { fetch: async () => ({ reason: 'SionixBot softban abc: spam' }) },
            members: { unban: async () => { unbans++; } },
        };
        const client = { guilds: { fetch: async () => guild } };
        const payload = { userId: '100000000000000701', banReason: 'SionixBot softban abc: spam', softbanRecovery: true, moderatorId: '100000000000000702', motivo: 'spam' };
        assert.equal(await perform(client, { guild_id: 'guild', kind: 'tempban' }, payload), 'softban_recovered');
        assert.equal(unbans, 1);
        // Runner persists the distinct outcome (not generic "confirmed").
        db.enqueueJob('job-soft', 'guild', 'tempban', payload, 1);
        const runner = createJobRunner({ store: db, now: () => 10, perform: (job, p) => perform(client, job, p) });
        assert.equal(await runner.tick(), 'softban_recovered');
        const row = db.raw.prepare('SELECT status,outcome FROM jobs WHERE id=?').get('job-soft');
        assert.deepEqual({ status: row.status, outcome: row.outcome }, { status: 'done', outcome: 'softban_recovered' });
    } finally { cleanup(); fresh('../dist/core/scheduler'); db.raw.close(); }
});

test('V4-F1-04: ManageGuild alone does not close tickets without effective ManageChannels', async () => {
    const db = createStore(':memory:');
    try {
        const { closeTicket } = require('../dist/modules/tickets/close');
        let manageChannels = false;
        let deleted = 0;
        const guild = {
            id: 'guild', ownerId: 'owner',
            roles: { fetch: async () => new Map() },
            members: {
                fetchMe: async () => ({ id: 'bot', permissionsIn: () => ({ has: () => true }) }),
                fetch: async ({ user }) => ({
                    id: user,
                    roles: { cache: new Map() },
                    permissions: { has: () => true }, // ManageGuild (e qualquer outra consulta guild-level)
                    permissionsIn: () => ({ has: () => manageChannels }),
                }),
            },
            channels: { fetch: async () => ({ id: 'chan-adm', guildId: 'guild', type: ChannelType.GuildText, delete: async () => { deleted++; } }) },
        };
        db.createTicket('guild', 'chan-adm', 'ticket-owner', 'Suporte');
        const base = { store: db, getSettings: () => ({ supportRoleId: 'support' }), guild, channelId: 'chan-adm', userId: 'admin-user' };
        assert.equal(await closeTicket(base), false, 'ManageGuild without effective ManageChannels is denied');
        assert.equal(deleted, 0);
        manageChannels = true;
        assert.equal(await closeTicket(base), true, 'ManageGuild + effective ManageChannels is allowed');
        assert.equal(deleted, 1);
    } finally { db.raw.close(); }
});

test('V4-F1-02: shutdown drains tracked in-flight operations before closing the store', async () => {
    fresh('../dist/core/lifecycle');
    const lifecycle = require('../dist/core/lifecycle');
    try {
        let release;
        const pending = new Promise(resolve => { release = resolve; });
        lifecycle.trackOperation(pending);
        assert.equal(lifecycle.inFlightCount(), 1);
        assert.equal(await lifecycle.drainInFlight(20), false, 'drain reports timeout while op is pending');
        release();
        assert.equal(await lifecycle.drainInFlight(500), true);
        assert.equal(lifecycle.inFlightCount(), 0);
    } finally { lifecycle.resetLifecycleForTests(); }
});

test('V4-F1-02: a running slash command completes before store close during shutdown', async () => {
    fresh('../dist/core/lifecycle');
    const lifecycle = require('../dist/core/lifecycle');
    const db = createStore(':memory:');
    const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => ({ modules: {} }) };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': config });
    fresh('../dist/core/embed');
    fresh('../dist/events/interactionCreate');
    try {
        const handler = require('../dist/events/interactionCreate');
        let commandDone = false;
        const client = { commands: new Map([['slow', {
            execute: async () => { await new Promise(r => setTimeout(r, 40)); commandDone = true; },
        }]]) };
        const interaction = {
            guildId: 'guild', commandName: 'slow', user: { id: 'user-1' },
            isChatInputCommand: () => true,
        };
        const running = handler.execute(interaction, client); // rastreada, não aguardada
        const steps = [];
        const stop = lifecycle.createShutdown({
            async stopJobs() { steps.push('jobs'); },
            async destroyClient() { steps.push(commandDone ? 'client-after-op' : 'client-before-op'); },
            closeStore() { steps.push(commandDone ? 'store-after-op' : 'store-before-op'); },
            drainTimeoutMs: 2000,
        });
        await stop();
        await running;
        assert.deepEqual(steps, ['jobs', 'client-after-op', 'store-after-op']);
    } finally {
        lifecycle.resetLifecycleForTests();
        cleanup(); fresh('../dist/events/interactionCreate'); fresh('../dist/core/embed'); db.raw.close();
    }
});

test('V4-F1-03: outbox appends are line-safe under many sequential failures and replay is atomic-ish', (t) => {
    const dir = fixture(t);
    const outbox = join(dir, 'outbox.jsonl');
    const failing = { registrarAcao: () => { throw new Error('db down (synthetic)'); } };
    const { recordModerationAudit, replayOutbox } = require('../dist/core/moderation-audit');
    for (let i = 0; i < 100; i++) {
        recordModerationAudit(failing, { guildId: 'guild', moderatorId: 'mod', targetId: `alvo-${i}`, action: 'warn', reason: `motivo ${i}` }, outbox);
    }
    const lines = readFileSync(outbox, 'utf8').trim().split('\n');
    assert.equal(lines.length, 100);
    for (const line of lines) JSON.parse(line); // nenhuma linha intercalada/corrompida
    // Replay com o banco ainda falhando preserva todas as pendências (tmp+rename).
    const summary = replayOutbox(failing, outbox);
    assert.equal(summary.remaining, 100);
    assert.equal(readFileSync(outbox, 'utf8').trim().split('\n').length, 100);
    assert.equal(existsSync(outbox + '.tmp'), false, 'no temp residue after atomic rewrite');
    const db = createStore(':memory:');
    try {
        assert.equal(replayOutbox(db, outbox).replayed, 100);
        assert.equal(db.raw.prepare('SELECT count(*) AS c FROM stats_mod').get().c, 100);
    } finally { db.raw.close(); }
});

test('V4-F1-03: outbox size cap refuses new entries without losing existing ones', (t) => {
    const dir = fixture(t);
    const outbox = join(dir, 'outbox.jsonl');
    writeFileSync(outbox, 'x'.repeat(64) + '\n');
    const failing = { registrarAcao: () => { throw new Error('db down (synthetic)'); } };
    const { recordModerationAudit } = require('../dist/core/moderation-audit');
    const result = recordModerationAudit(failing, { guildId: 'guild', moderatorId: 'mod', targetId: 'alvo', action: 'ban', reason: 'spam' }, outbox, 32);
    assert.equal(result.recorded, false);
    assert.equal(result.queued, false);
    assert.equal(result.outboxFull, true);
    assert.equal(readFileSync(outbox, 'utf8').length, 65, 'existing outbox content untouched');
});

test('V4-F1-06: security diagnostics report orphan tickets/channels read-only', () => {
    const db = createStore(':memory:');
    try {
        db.createTicket('guild', 'chan-here', 'user-1', 'Suporte');
        db.createTicket('guild', 'chan-gone', 'user-2', 'Suporte');
        const { security } = require('../dist/web/community');
        const guild = {
            id: 'guild',
            channels: [
                { id: 'chan-here', name: 'ticket-222' },
                { id: 'chan-orphan', name: 'ticket-999' },
            ],
            categories: [], roles: [],
            permissions: { roles: true, tickets: true },
        };
        const { rows } = security(db, guild);
        const diagnose = Object.fromEntries(rows.map(r => [r.control, r.status]));
        assert.match(diagnose['Tickets abertos sem canal localizado'], /^1 /);
        assert.match(diagnose['Canais ticket-* sem registro'], /^1 /);
        assert.equal(db.listOpenTickets('guild').length, 2, 'diagnostics did not mutate records');
    } finally { db.raw.close(); }
});

test('V4-F1-05: migration matrix — clean install, reopen, partial v5, interrupted rollback, unknown version', (t) => {
    const dir = fixture(t);
    const file = join(dir, 'matrix.db');
    // Instalação limpa
    let db = createStore(file);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion);
    db.raw.close();
    // Reabertura idempotente
    db = createStore(file);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion);
    db.raw.close();
    // Estado parcial v5 (sem op_id): reabrir aplica só a migração 6
    {
        const raw = new (require('../dist/core/sqlite-adapter').Database)(file);
        raw.exec('DROP INDEX IF EXISTS stats_mod_op_id');
        raw.exec('ALTER TABLE stats_mod DROP COLUMN op_id');
        raw.exec('PRAGMA user_version = 5');
        raw.close();
    }
    db = createStore(file);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion);
    db.registrarAcao('guild', 'mod', 'alvo', 'warn', 'sintético', 'op-matrix-1');
    assert.equal(db.raw.prepare('SELECT count(*) AS c FROM stats_mod WHERE op_id=?').get('op-matrix-1').c, 1);
    db.raw.close();
    // Migração interrompida por falha de DDL: transação inteira rola para trás
    {
        const raw = new (require('../dist/core/sqlite-adapter').Database)(file);
        raw.exec('DROP INDEX IF EXISTS tickets_one_open_per_user');
        raw.exec('DROP INDEX IF EXISTS stats_mod_op_id');
        raw.exec('ALTER TABLE stats_mod DROP COLUMN op_id');
        raw.exec('PRAGMA user_version = 4');
        raw.exec('DROP TABLE stats_mod');
        raw.close();
    }
    assert.throws(() => createStore(file));
    {
        const raw = new (require('../dist/core/sqlite-adapter').Database)(file);
        assert.equal(raw.prepare('PRAGMA user_version').get().user_version, 4, 'version unchanged after failed migration');
        assert.equal(raw.prepare("SELECT 1 FROM sqlite_schema WHERE name='tickets_one_open_per_user'").get(), undefined, 'index creation rolled back too');
        raw.exec(`CREATE TABLE stats_mod (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, moderator_id TEXT, alvo_id TEXT, acao TEXT, motivo TEXT, created_at INTEGER)`);
        raw.close();
    }
    db = createStore(file);
    assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion, 'migration completes after fixture repair');
    db.raw.close();
    // Versão desconhecida: falha fechada, sem tocar nos dados
    {
        const raw = new (require('../dist/core/sqlite-adapter').Database)(file);
        raw.exec('PRAGMA user_version = 99');
        raw.close();
    }
    assert.throws(() => createStore(file), /incompatível/);
});


test('A1: recovery with ban not yet visible retries instead of cancelling; last attempt becomes audited review', async () => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db });
    fresh('../dist/core/scheduler');
    try {
        const { perform } = require('../dist/core/scheduler');
        const guild = {
            available: true,
            bans: { fetch: async () => { throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); } },
            members: { unban: async () => { throw new Error('must not be called'); } },
        };
        const client = { guilds: { fetch: async () => guild } };
        const payload = { userId: '100000000000000801', banReason: 'SionixBot softban abc: spam', softbanRecovery: true, moderatorId: '100000000000000802', motivo: 'spam' };
        await assert.rejects(
            perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 1 }, payload),
            (e) => e.status === 503,
        );
        assert.equal(await perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 5 }, payload), 'review_required');
        const rows = db.getHistoricoAlvo('guild', '100000000000000801');
        assert.equal(rows.length, 1);
        assert.equal(rows[0].acao, 'softban-review');
    } finally { cleanup(); fresh('../dist/core/scheduler'); db.raw.close(); }
});

test('A1: recovery unban racing a concurrent unban (10026) counts as recovered', async () => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db });
    fresh('../dist/core/scheduler');
    try {
        const { perform } = require('../dist/core/scheduler');
        const guild = {
            available: true,
            bans: { fetch: async () => ({ reason: 'SionixBot softban abc: spam' }) },
            members: { unban: async () => { throw Object.assign(new Error('Unknown Ban'), { code: 10026 }); } },
        };
        const client = { guilds: { fetch: async () => guild } };
        const payload = { userId: '100000000000000901', banReason: 'SionixBot softban abc: spam', softbanRecovery: true, moderatorId: '100000000000000902', motivo: 'spam' };
        assert.equal(await perform(client, { guild_id: 'guild', kind: 'tempban', attempts: 1 }, payload), 'softban_recovered');
        assert.equal(db.getHistoricoAlvo('guild', '100000000000000901')[0].acao, 'softban-unban');
    } finally { cleanup(); fresh('../dist/core/scheduler'); db.raw.close(); }
});

test('M5: drainInFlight also awaits operations started during the drain itself', async () => {
    fresh('../dist/core/lifecycle');
    const lifecycle = require('../dist/core/lifecycle');
    try {
        let secondDone = false;
        lifecycle.trackOperation(new Promise(resolve => setTimeout(() => {
            lifecycle.trackOperation(new Promise(r2 => setTimeout(() => { secondDone = true; r2(); }, 30)));
            resolve();
        }, 10)));
        assert.equal(await lifecycle.drainInFlight(2000), true);
        assert.equal(secondDone, true, 'operation spawned mid-drain was awaited (loop snapshots)');
    } finally { lifecycle.resetLifecycleForTests(); }
});

test('M4: fresh replay lock skips without losing entries; stale lock is reclaimed', (t) => {
    const dir = fixture(t);
    const outbox = join(dir, 'outbox.jsonl');
    const entry = JSON.stringify({ opId: 'op-lock-1', guildId: 'guild', moderatorId: 'mod', targetId: 'alvo', action: 'ban', reason: 'spam' });
    writeFileSync(outbox, entry + '\n');
    writeFileSync(outbox + '.lock', '');
    const { replayOutbox } = require('../dist/core/moderation-audit');
    const db = createStore(':memory:');
    try {
        const skipped = replayOutbox(db, outbox);
        assert.equal(skipped.skipped, true);
        assert.equal(readFileSync(outbox, 'utf8').trim(), entry, 'entries preserved while locked');
        const stale = new Date(Date.now() - 120_000);
        require('node:fs').utimesSync(outbox + '.lock', stale, stale);
        const replayed = replayOutbox(db, outbox);
        assert.equal(replayed.replayed, 1);
        assert.equal(existsSync(outbox + '.lock'), false, 'lock released after replay');
    } finally { db.raw.close(); }
});

test('A1: rescheduleJob only moves pending jobs', () => {
    const db = createStore(':memory:');
    try {
        db.enqueueJob('job-r', 'guild', 'tempban', {}, 100);
        assert.equal(db.rescheduleJob('guild', 'job-r', 5000).changes, 1);
        assert.equal(db.raw.prepare('SELECT due_at FROM jobs WHERE id=?').get('job-r').due_at, 5000);
        db.cancelJob('guild', 'job-r');
        assert.equal(db.rescheduleJob('guild', 'job-r', 9000).changes, 0, 'cancelled jobs are not rescheduled');
        assert.equal(db.rescheduleJob('other-guild', 'job-r', 9000).changes, 0, 'guild-scoped');
    } finally { db.raw.close(); }
});
