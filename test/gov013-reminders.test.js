// GOV-013C / V4-013-08: comportamento de lembretes vencidos pós-migração.
// Handler é substituto do perform real do scheduler (DM via Discord) —
// nenhum envio real acontece; o que se prova é claim/lease/settle/duplicidade.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { createJobRunner } = require('../dist/core/job-runner');
const { Database } = require('../dist/core/sqlite-adapter');

const PAST = 1_000_000;

function runnerFor(db, perform, nowRef, extra = {}) {
    return createJobRunner({ store: db, perform, now: () => nowRef.value, ...extra });
}
async function drainAll(runner, max = 1000) {
    let n = 0;
    while (n < max) {
        const out = await runner.tick();
        if (out === undefined) break;
        n++;
    }
    return n;
}

test('overdue burst: 100 legacy-style reminders across guilds delivered exactly once each', async () => {
    const db = createStore(':memory:');
    try {
        for (let i = 0; i < 100; i++) {
            db.enqueueJob(`legacy-reminder:${i}`, i % 2 ? 'guild-b' : 'guild-a', 'reminder', { userId: `user-${i}`, message: `m${i}` }, PAST + i);
        }
        const sent = [];
        const nowRef = { value: PAST + 10_000_000 };
        const runner = runnerFor(db, async (job, payload) => { sent.push(payload.userId); }, nowRef);
        const ran = await drainAll(runner);
        assert.equal(ran, 100);
        assert.equal(new Set(sent).size, 100, 'no duplicates');
        assert.equal(db.raw.prepare("SELECT count(*) c FROM jobs WHERE status='done'").get().c, 100);
        assert.equal(db.raw.prepare("SELECT count(*) c FROM jobs WHERE guild_id='guild-a' AND status='done'").get().c, 50);
        const again = await drainAll(runner);
        assert.equal(again, 0, 'terminal jobs are never redelivered');
        assert.equal(sent.length, 100);
    } finally { db.raw.close(); }
});

test('permanent REST failure (DM closed: HTTP 403/code 50007): failed once, alerted, never marked done', async () => {
    const db = createStore(':memory:');
    try {
        db.enqueueJob('j-fechado', 'G', 'reminder', { userId: 'fechado', message: 'oi' }, PAST);
        const failed = [];
        const nowRef = { value: PAST + 1000 };
        const runner = runnerFor(db, async () => {
            throw Object.assign(new Error('Cannot send messages to this user'), { status: 403, code: 50007 });
        }, nowRef, { onFailed: (job, outcome) => failed.push([job.id, outcome]) });
        await drainAll(runner);
        const row = db.getJob('j-fechado');
        assert.equal(row.status, 'failed');
        assert.equal(row.outcome, 'permanent_error');
        assert.deepEqual(failed, [['j-fechado', 'permanent_error']]);
    } finally { db.raw.close(); }
});

test('temporary failure (429 + retryAfter): pending with backoff, then delivered once', async () => {
    const db = createStore(':memory:');
    try {
        db.enqueueJob('j-429', 'G', 'reminder', { userId: 'u1', message: 'oi' }, PAST);
        let calls = 0;
        const nowRef = { value: PAST + 1000 };
        const runner = runnerFor(db, async () => {
            calls++;
            if (calls === 1) throw Object.assign(new Error('rate limited'), { status: 429, retryAfter: 5000 });
        }, nowRef);
        await runner.tick();
        let row = db.getJob('j-429');
        assert.equal(row.status, 'pending');
        assert.equal(row.outcome, 'rate_limited');
        assert.ok(row.due_at >= nowRef.value + 5000, `retry honra retryAfter (due=${row.due_at})`);
        await runner.tick();
        assert.equal(calls, 1, 'not retried before due time');
        nowRef.value = row.due_at + 1;
        await runner.tick();
        assert.equal(calls, 2);
        row = db.getJob('j-429');
        assert.equal(row.status, 'done');
    } finally { db.raw.close(); }
});

test('restart during processing: expired lease is reclaimed and delivered (at-least-once documented)', async () => {
    const db = createStore(':memory:');
    try {
        db.enqueueJob('j-crash', 'G', 'reminder', { userId: 'u9', message: 'oi' }, PAST);
        // simula crash após claim, antes do settle:
        const claimed = db.claimJob(PAST + 1000, 60_000);
        assert.equal(claimed.id, 'j-crash');
        assert.equal(claimed.attempts, 1);
        const sent = [];
        const nowRef = { value: PAST + 1000 + 61_000 }; // lease expirado
        const runner = runnerFor(db, async (job, payload) => { sent.push(payload.userId); }, nowRef);
        await runner.tick();
        assert.deepEqual(sent, ['u9'], 'reclaimed and delivered after restart');
        assert.equal(db.getJob('j-crash').status, 'done');
        await runner.tick();
        assert.equal(sent.length, 1, 'no third delivery');
    } finally { db.raw.close(); }
});

test('cancelled before due: never delivered', async () => {
    const db = createStore(':memory:');
    try {
        db.enqueueJob('j-cancel', 'G', 'reminder', { userId: 'u1', message: 'oi' }, PAST + 60_000);
        assert.ok(db.cancelJob('G', 'j-cancel'));
        let calls = 0;
        const nowRef = { value: PAST + 120_000 };
        const runner = runnerFor(db, async () => { calls++; }, nowRef);
        await drainAll(runner);
        assert.equal(calls, 0);
        assert.equal(db.getJob('j-cancel').status, 'cancelled');
    } finally { db.raw.close(); }
});

test('legacy migration: identity preserved, invalid rows excluded, reopen does not duplicate', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-lembretes-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'legacy.db');
    const legacy = new Database(file);
    legacy.exec(`CREATE TABLE reminders (id INTEGER PRIMARY KEY, user_id TEXT, channel_id TEXT, guild_id TEXT, mensagem TEXT, expires_at INTEGER);
        INSERT INTO reminders VALUES
          (7,'U1','C-apagado','GA','vencido ha dias',1000),
          (8,'U2','C1','GB','futuro sintetico',9999999999999),
          (9,'U3','C1',NULL,'sem guild',1000),
          (10,NULL,'C1','GA','sem user',1000),
          (11,'U4','C1','GA','sem expiry',NULL);`);
    legacy.close();
    let db = createStore(file);
    try {
        const jobs = db.raw.prepare("SELECT id, payload FROM jobs WHERE kind='reminder' ORDER BY id").all();
        assert.deepEqual(jobs.map(j => j.id), ['legacy-reminder:7', 'legacy-reminder:8']);
        const p0 = JSON.parse(jobs[0].payload);
        assert.deepEqual(Object.keys(p0).sort(), ['message', 'userId'], 'payload sem channelId: canal apagado é irrelevante p/ DM');
        db.raw.close();
        db = createStore(file); // repetida: migração roda uma vez (user_version)
        const again = db.raw.prepare("SELECT count(*) c FROM jobs WHERE kind='reminder'").get().c;
        assert.equal(again, 2, 'no duplicated legacy jobs on reopen');
    } finally { db.raw.close(); }
});
