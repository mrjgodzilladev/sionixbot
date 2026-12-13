const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { Database } = require('../dist/core/sqlite-adapter');
const { createStore, schemaVersion } = require('../dist/core/store');
const { copyDatabase, restoreDatabase } = require('../dist/core/sqlite-backup');
const { createJobRunner } = require('../dist/core/job-runner');
const { createShutdown, resetLifecycleForTests } = require('../dist/core/lifecycle');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-test-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return name => join(dir, name);
}

test('legacy SQLite migration preserves and scopes guild data', t => {
    const file = fixture(t)('legacy.db');
    const legacy = new Database(file);
    legacy.exec(`CREATE TABLE reminders (id INTEGER PRIMARY KEY, user_id TEXT, channel_id TEXT, guild_id TEXT, mensagem TEXT, expires_at INTEGER);
        INSERT INTO reminders VALUES (1,'user','channel','A','synthetic',10);`);
    legacy.close();

    const db = createStore(file);
    try {
        assert.equal(db.raw.prepare('PRAGMA user_version').get().user_version, schemaVersion);
        assert.equal(db.claimJob(10, 100).guild_id, 'A');
        db.putSettings('A', { logs: { channelId: 'synthetic-A' } });
        assert.equal(db.getSettings('B'), undefined);
        db.addWarn('A', 'user', 'moderator', 'synthetic');
        assert.equal(db.getWarns('A', 'user').length, 1);
        assert.equal(db.getWarns('B', 'user').length, 0);
        db.registerRolePanel('A', 'channel', 'message', 'role');
        assert.equal(db.getRolePanel('B', 'message'), undefined);
    } finally {
        db.raw.close();
    }
});

test('backup includes WAL changes and restore validates before writing', async t => {
    const path = fixture(t);
    const db = createStore(path('original.db'));
    try {
        db.putSettings('A', { prefix: '!' });
        await copyDatabase(db.raw, path('backup.db'));
        await restoreDatabase(path('backup.db'), path('restored.db'));
        await assert.rejects(restoreDatabase(path('backup.db'), path('original.db')), { code: 'EEXIST' });
        const restored = createStore(path('restored.db'));
        try {
            assert.deepEqual(JSON.parse(restored.getSettings('A')), { prefix: '!' });
        } finally {
            restored.raw.close();
        }
        writeFileSync(path('bad.db'), 'not SQLite');
        await assert.rejects(restoreDatabase(path('bad.db'), path('other.db')));
        assert.throws(() => createStore(path('bad.db')));
    } finally {
        db.raw.close();
    }
});

test('jobs recover expired claims after restart and respect retry, cancellation and guild boundaries', async t => {
    const file = fixture(t)('jobs.db');
    let db = createStore(file);
    try {
        assert.equal(db.enqueueJob('job', 'A', 'reminder', { userId: 'fake' }, 100), true);
        assert.equal(db.claimJob(99, 10), undefined);
        assert.equal(db.claimJob(100, 10).attempts, 1);
        assert.equal(db.cancelJob('A', 'job').changes, 0);
        db.raw.close();
        db = createStore(file);
        assert.equal(db.claimJob(109, 10), undefined);
        assert.equal(db.cancelJob('B', 'job').changes, 0);

        let current = 110;
        let calls = 0;
        const runner = createJobRunner({
            store: db, now: () => current,
            perform: async () => {
                calls++;
                if (calls === 1) throw Object.assign(new Error(), { status: 429, retryAfter: 9000 });
            },
        });
        await Promise.all([runner.tick(), runner.tick()]);
        const job = () => db.raw.prepare('SELECT status,attempts,due_at FROM jobs WHERE id=?').get('job');
        assert.equal(calls, 1);
        assert.equal(job().status, 'pending');
        assert.equal(job().due_at, 9110);
        current = 9110;
        await runner.tick();
        assert.equal(job().status, 'done');
        assert.equal(job().attempts, 3);
        assert.equal(db.enqueueJob('cancel', 'A', 'reminder', { userId: 'owner' }, current), true);
        assert.equal(db.cancelReminder('A', 'other', 'cancel').changes, 0);
        assert.equal(db.cancelReminder('B', 'owner', 'cancel').changes, 0);
        assert.equal(db.cancelReminder('A', 'owner', 'cancel').changes, 1);
        assert.equal(db.claimJob(current, 10), undefined);
    } finally {
        db.raw.close();
    }
});

test('a permanent API failure stops retries without deleting the job', async () => {
    const db = createStore(':memory:');
    try {
        db.enqueueJob('job', 'A', 'reminder', {}, 1);
        const runner = createJobRunner({
            store: db, now: () => 2,
            perform: async () => { throw Object.assign(new Error(), { status: 403 }); },
        });
        await runner.tick();
        assert.equal(db.raw.prepare('SELECT status FROM jobs').get().status, 'failed');
        assert.equal(db.claimJob(50, 10), undefined);
    } finally {
        db.raw.close();
    }
});

test('shutdown closes the store after draining jobs even if client teardown fails', async () => {
    const steps = [];
    const stop = createShutdown({
        destroyClient() { steps.push('client'); throw new Error('synthetic'); },
        async stopJobs() { steps.push('jobs'); },
        closeStore() { steps.push('store'); },
    });
    const first = stop();
    assert.equal(first, stop());
    await assert.rejects(first, /synthetic/);
    // Fase 1 (Onda 4): drenar jobs antes de destruir o cliente; store por último.
    assert.deepEqual(steps, ['jobs', 'client', 'store']);
    resetLifecycleForTests();
});

test('per-guild queue limit keeps space available for another server', () => {
    const db = createStore(':memory:');
    try {
        for (let i = 0; i < 500; i++) assert.equal(db.enqueueJob(`A-${i}`, 'A', 'reminder', {}, 1), true);
        assert.equal(db.enqueueJob('full', 'A', 'reminder', {}, 1), false);
        assert.equal(db.enqueueJob('B-1', 'B', 'reminder', {}, 1), true);
    } finally {
        db.raw.close();
    }
});
