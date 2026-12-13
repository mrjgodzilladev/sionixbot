const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync, writeFileSync, readFileSync, symlinkSync, statSync, chmodSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Database } = require('../dist/core/sqlite-adapter');
const { createStore, APP_ID, schemaVersion } = require('../dist/core/store');
const { copyDatabase, restoreDatabase } = require('../dist/core/sqlite-backup');
const { ensureDataDir } = require('../dist/core/data-dir');
const { createJobRunner } = require('../dist/core/job-runner');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-int-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}

test('store stamps application identity, enables FK pragma and reports zero orphans when consistent', () => {
    const db = createStore(':memory:');
    try {
        assert.equal(db.raw.prepare('PRAGMA application_id').get().application_id, APP_ID);
        assert.equal(db.raw.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
        db.addWarn('guild', 'user-1', 'mod-1', 'sintético');
        db.createTicket('guild', 'chan-1', 'user-1', 'Suporte');
        const report = db.getIntegrityReport();
        assert.equal(report.totalOrphans, 0);
        assert.equal(report.suspendedRolePanels, 0);
    } finally { db.raw.close(); }
});

test('integrity report detects relational orphans and legacy null-guild rows (read-only)', () => {
    const db = createStore(':memory:');
    try {
        db.raw.prepare('INSERT INTO giveaway_entries (giveaway_id,user_id) VALUES (9999,?)').run('user-orphan');
        db.raw.prepare('INSERT INTO poll_votes (poll_id,user_id,option_index) VALUES (9999,?,0)').run('user-orphan');
        db.raw.prepare('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (9999,?,?)').run('user-orphan', 'up');
        db.raw.prepare('INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES (NULL,?,?,?,1)').run('user-orphan', 'mod', 'legado');
        const report = db.getIntegrityReport();
        assert.equal(report.entriesWithoutGiveaway, 1);
        assert.equal(report.pollVotesWithoutPoll, 1);
        assert.equal(report.suggestionVotesWithoutSuggestion, 1);
        assert.equal(report.warnsWithoutGuild, 1);
        assert.equal(report.totalOrphans, 4);
    } finally { db.raw.close(); }
});

test('restore rejects a foreign database that merely contains a tickets table', async (t) => {
    const dir = fixture(t);
    const foreign = join(dir, 'foreign.db');
    const raw = new Database(foreign);
    raw.exec('CREATE TABLE tickets (id INTEGER); PRAGMA user_version = 6;');
    raw.close();
    await assert.rejects(restoreDatabase(foreign, join(dir, 'out.db')), /identidade/);
});

test('restore rejects a database stamped for another application', async (t) => {
    const dir = fixture(t);
    const foreign = join(dir, 'foreign2.db');
    const raw = new Database(foreign);
    raw.exec(`CREATE TABLE tickets (id INTEGER); CREATE TABLE guild_settings (guild_id TEXT);
        CREATE TABLE jobs (id TEXT); CREATE TABLE stats_mod (id INTEGER); CREATE TABLE warns (id INTEGER);
        PRAGMA user_version = 6; PRAGMA application_id = 999;`);
    raw.close();
    await assert.rejects(restoreDatabase(foreign, join(dir, 'out2.db')), /outra aplicação/);
});

test('restore accepts a legacy v0 database and migration preserves its rows', async (t) => {
    const dir = fixture(t);
    const legacy = join(dir, 'legacy.db');
    const raw = new Database(legacy);
    raw.exec(`CREATE TABLE warns (id INTEGER PRIMARY KEY, guild_id TEXT, user_id TEXT, moderator_id TEXT, reason TEXT, created_at INTEGER);
        CREATE TABLE tickets (id INTEGER PRIMARY KEY, guild_id TEXT, channel_id TEXT, user_id TEXT, category TEXT, status TEXT DEFAULT 'aberto', created_at INTEGER, closed_at INTEGER, closed_by TEXT, close_reason TEXT);
        CREATE TABLE suggestions (id INTEGER PRIMARY KEY, guild_id TEXT);
        CREATE TABLE polls (id INTEGER PRIMARY KEY, guild_id TEXT);
        CREATE TABLE stats_mod (id INTEGER PRIMARY KEY, guild_id TEXT, moderator_id TEXT, alvo_id TEXT, acao TEXT, motivo TEXT, created_at INTEGER);
        CREATE TABLE reminders (id INTEGER PRIMARY KEY, user_id TEXT, channel_id TEXT, guild_id TEXT, mensagem TEXT, expires_at INTEGER);
        INSERT INTO reminders VALUES (1,'user-legado','chan','guild-legada','mensagem sintética', 4102444800000);`);
    raw.close();
    const restoredPath = join(dir, 'restored.db');
    await restoreDatabase(legacy, restoredPath);
    const db = createStore(restoredPath);
    try {
        assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion);
        const job = db.claimJob(4102444800000, 1000);
        assert.equal(job.id, 'legacy-reminder:1');
        assert.equal(JSON.parse(job.payload).userId, 'user-legado');
    } finally { db.raw.close(); }
});

test('restore rejects truncated files and refuses symlink destinations without touching targets', async (t) => {
    const dir = fixture(t);
    const db = createStore(join(dir, 'good.db'));
    db.addWarn('guild', 'user-1', 'mod-1', 'sintético');
    db.raw.close();
    const good = readFileSync(join(dir, 'good.db'));
    const truncated = join(dir, 'truncated.db');
    writeFileSync(truncated, good.subarray(0, 120));
    await assert.rejects(restoreDatabase(truncated, join(dir, 'out-trunc.db')));
    const target = join(dir, 'target.txt');
    writeFileSync(target, 'keep-me');
    const link = join(dir, 'link.db');
    symlinkSync(target, link);
    const source = new Database(join(dir, 'good.db'), { readOnly: true });
    try {
        await assert.rejects(copyDatabase(source, link));
    } finally { source.close(); }
    assert.equal(readFileSync(target, 'utf8'), 'keep-me');
});

test('ensureDataDir creates 0700, tightens loose dirs and refuses to follow symlinks', (t) => {
    const dir = fixture(t);
    const freshDir = join(dir, 'data');
    assert.deepEqual(ensureDataDir(freshDir), { created: true, adjusted: false, symlink: false });
    assert.equal(statSync(freshDir).mode & 0o777, 0o700);
    const loose = join(dir, 'loose');
    require('node:fs').mkdirSync(loose, { mode: 0o755 });
    chmodSync(loose, 0o755);
    const adjusted = ensureDataDir(loose);
    assert.equal(adjusted.adjusted, true);
    assert.equal(statSync(loose).mode & 0o777, 0o700);
    const realTarget = join(dir, 'real-target');
    require('node:fs').mkdirSync(realTarget, { mode: 0o755 });
    chmodSync(realTarget, 0o755);
    const linkDir = join(dir, 'linkdir');
    symlinkSync(realTarget, linkDir, 'dir');
    const viaLink = ensureDataDir(linkDir);
    assert.equal(viaLink.symlink, true);
    assert.equal(statSync(realTarget).mode & 0o777, 0o755, 'symlink target untouched');
});

test('jobs: concurrent runners claim once; settle failure keeps lease recovery; duplicate id throws', async () => {
    const db = createStore(':memory:');
    try {
        db.enqueueJob('job-x', 'guild', 'reminder', {}, 1);
        assert.throws(() => db.enqueueJob('job-x', 'guild', 'reminder', {}, 1), /UNIQUE|constraint/i);
        let calls = 0;
        const perform = async () => { calls++; await new Promise(r => setTimeout(r, 25)); };
        const r1 = createJobRunner({ store: db, now: () => 100, perform });
        const r2 = createJobRunner({ store: db, now: () => 100, perform });
        await Promise.all([r1.tick(), r2.tick()]);
        assert.equal(calls, 1);
        assert.equal(db.raw.prepare('SELECT status FROM jobs WHERE id=?').get('job-x').status, 'done');

        // Falha de persistência no settle: job permanece running e o lease o recupera.
        db.enqueueJob('job-y', 'guild', 'reminder', {}, 1);
        const flaky = { ...db, settleJob: () => { throw new Error('disk gone (synthetic)'); } };
        const r3 = createJobRunner({ store: flaky, now: () => 1000, perform: async () => {} });
        await assert.rejects(r3.tick(), /disk gone/);
        assert.equal(db.raw.prepare('SELECT status,attempts FROM jobs WHERE id=?').get('job-y').status, 'running');
        const reclaimed = db.claimJob(1000 + 5 * 60_000 + 1, 1000);
        assert.equal(reclaimed.id, 'job-y');
        assert.equal(reclaimed.attempts, 2);
    } finally { db.raw.close(); }
});
