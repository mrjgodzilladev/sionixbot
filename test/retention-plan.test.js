// GOV-017A Onda 4: Retention Planner SOMENTE LEITURA (F1-RET-02).
// Nenhum cenário escreve, expurga ou cria automação: invariantes provadas
// por hash do arquivo, contagens inalteradas e recusa de qualquer flag
// destrutiva. Relógio determinístico injetado em todos os cenários.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { buildRetentionPlan, addMonthsClamped } = require('../dist/core/retention-plan');

const GA = '100000000000000101';
const U = '100000000000000201';
const NOW = Date.UTC(2026, 11, 13, 12, 0, 0); // 2026-12-13T12:00Z determinístico
const DAY = 86400000;
const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const byId = (plan, id) => plan.categories.find(c => c.id === id);

function buildFixture(t, fill) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-retention-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'sionix.db');
    const db = createStore(file);
    if (fill) fill(db);
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();
    return { dir, file };
}
const job = (db, id, status, dueAt, outcome = null, payload = {}) =>
    db.raw.prepare('INSERT INTO jobs (id,guild_id,kind,payload,status,due_at,attempts,lease_until,outcome) VALUES (?,?,?,?,?,?,?,?,?)')
        .run(id, GA, 'reminder', JSON.stringify({ userId: U, ...payload }), status, dueAt, status === 'failed' ? 5 : 1, null, outcome);

test('RP-01/RP-22/RP-23: empty database yields zeroed COMPLETED plan; file and report stay clean', (t) => {
    const { file } = buildFixture(t);
    const before = hash(file);
    const plan = buildRetentionPlan(file, { now: NOW });
    assert.equal(plan.status, 'COMPLETED');
    assert.ok(plan.categories.every(c => c.total === 0 && c.potentiallyEligible === 0));
    assert.equal(hash(file), before, 'arquivo principal inalterado');
    assert.ok(!JSON.stringify(plan).includes(U), 'relatório sem IDs de titulares');
});

test('RP-02/RP-03/RP-15: terminal jobs past 90d eligible; pending blocked; boundary is strict', (t) => {
    const { file } = buildFixture(t, (db) => {
        job(db, 'old-done', 'done', NOW - 91 * DAY, 'confirmed');
        job(db, 'edge-exact', 'done', NOW - 90 * DAY, 'confirmed'); // exatamente no corte: ainda dentro do prazo
        job(db, 'recent', 'done', NOW - 10 * DAY, 'confirmed');
        job(db, 'old-failed', 'failed', NOW - 200 * DAY, 'gave_up');
        job(db, 'old-pending', 'pending', NOW - 365 * DAY);
        job(db, 'old-running', 'running', NOW - 365 * DAY);
    });
    const plan = buildRetentionPlan(file, { now: NOW });
    const term = byId(plan, 'jobs.terminal');
    assert.equal(term.total, 4);
    assert.equal(term.potentiallyEligible, 2, 'old-done + old-failed');
    assert.equal(term.withinPeriod, 2, 'edge-exact + recent');
    const nonTerm = byId(plan, 'jobs.nonTerminal');
    assert.equal(nonTerm.total, 2);
    assert.equal(nonTerm.blocked, 2);
});

test('calendar arithmetic: month clamping, leap years and invalid/edge inputs (RP-15)', () => {
    const jan31 = Date.UTC(2023, 0, 31);
    assert.equal(new Date(addMonthsClamped(jan31, 1)).toISOString(), '2023-02-28T00:00:00.000Z');
    assert.equal(new Date(addMonthsClamped(Date.UTC(2024, 1, 29), -12)).toISOString(), '2023-02-28T00:00:00.000Z');
    assert.equal(new Date(addMonthsClamped(Date.UTC(2024, 0, 31), 12)).toISOString(), '2025-01-31T00:00:00.000Z');
    assert.equal(addMonthsClamped(NOW, 0), NOW);
});

test('RP-06/RP-07: open tickets blocked; closed past 12 calendar months eligible', (t) => {
    const { file } = buildFixture(t, (db) => {
        const ins = (id, ch, status, closedAt) => db.raw.prepare(
            'INSERT INTO tickets (id,guild_id,channel_id,user_id,category,status,created_at,closed_at,closed_by,close_reason) VALUES (?,?,?,?,\'Suporte\',?,?,?,NULL,NULL)')
            .run(id, GA, ch, U, status, NOW - 800 * DAY, closedAt);
        ins(1, 'C1', 'aberto', null);
        ins(2, 'C2', 'fechado', NOW - 400 * DAY);
        ins(3, 'C3', 'fechado', NOW - 30 * DAY);
        ins(4, 'C4', 'fechado', null);
    });
    const plan = buildRetentionPlan(file, { now: NOW });
    assert.equal(byId(plan, 'tickets.open').blocked, 1);
    const closed = byId(plan, 'tickets.closed');
    assert.equal(closed.total, 3);
    assert.equal(closed.potentiallyEligible, 1);
    assert.equal(closed.unknownAge, 1);
});

test('RP-05/RP-16: stats_mod past 24m eligible only without op_id; with op_id goes to review (idempotency preserved)', (t) => {
    const { file } = buildFixture(t, (db) => {
        const ins = (id, alvo, created, opId) => db.raw.prepare(
            'INSERT INTO stats_mod (id,guild_id,moderator_id,alvo_id,acao,motivo,created_at,op_id) VALUES (?,?,?,?,\'warn\',\'x\',?,?)')
            .run(id, GA, '100000000000000203', alvo, created, opId);
        ins(1, U, NOW - 800 * DAY, null);
        ins(2, U, NOW - 800 * DAY, 'op-protegido-1');
        ins(3, U, NOW - 10 * DAY, null);
    });
    const plan = buildRetentionPlan(file, { now: NOW });
    const c = byId(plan, 'stats_mod');
    assert.equal(c.total, 3);
    assert.equal(c.potentiallyEligible, 1);
    assert.equal(c.review, 1);
});

test('RP-08: warns are never eligible here (no reliable guild-exit evidence)', (t) => {
    const { file } = buildFixture(t, (db) => {
        db.raw.prepare('INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES (?,?,?,?,?)').run(GA, U, '100000000000000203', 'antigo', NOW - 3000 * DAY);
    });
    const c = byId(buildRetentionPlan(file, { now: NOW }), 'warns');
    assert.equal(c.total, 1);
    assert.equal(c.potentiallyEligible, 0);
    assert.equal(c.review, 1);
});

test('RP-09/RP-10/RP-12: suggestions/polls use age as declared proxy; role_panels always manual review', (t) => {
    const { file } = buildFixture(t, (db) => {
        db.raw.prepare('INSERT INTO suggestions (id,guild_id,channel_id,message_id,author_id,content,anonymous,upvotes,downvotes,created_at) VALUES (1,?,\'C1\',\'S1\',?, \'velha\',0,0,0,?)').run(GA, U, NOW - 500 * DAY);
        db.raw.prepare('INSERT INTO suggestions (id,guild_id,channel_id,message_id,author_id,content,anonymous,upvotes,downvotes,created_at) VALUES (2,?,\'C1\',\'S2\',?, \'nova\',0,0,0,?)').run(GA, U, NOW - DAY);
        db.raw.prepare('INSERT INTO polls (id,guild_id,channel_id,message_id,question,options,created_at) VALUES (1,?,\'C1\',\'P1\',?,\'["a"]\',?)').run(GA, 'pergunta antiga', NOW - 400 * DAY);
        db.raw.prepare('INSERT INTO role_panels (guild_id,channel_id,message_id,role_id) VALUES (?, \'C1\',\'M1\',\'R1\')').run(GA);
    });
    const plan = buildRetentionPlan(file, { now: NOW });
    assert.equal(byId(plan, 'suggestions').potentiallyEligible, 1);
    assert.equal(byId(plan, 'polls').potentiallyEligible, 1);
    assert.match(byId(plan, 'polls').note, /proxy/);
    assert.equal(byId(plan, 'role_panels').review, 1);
});

test('RP-11: ended giveaways past 12m eligible with associated entries counted; running blocked', (t) => {
    const { file } = buildFixture(t, (db) => {
        db.raw.prepare('INSERT INTO giveaways (id,guild_id,channel_id,message_id,prize,winners,ends_at,ended,host_id) VALUES (1,?,\'C1\',\'G1\',\'p\',1,?,1,?)').run(GA, NOW - 500 * DAY, '100000000000000203');
        db.raw.prepare('INSERT INTO giveaways (id,guild_id,channel_id,message_id,prize,winners,ends_at,ended,host_id) VALUES (2,?,\'C1\',\'G2\',\'p\',1,?,0,?)').run(GA, NOW + DAY, '100000000000000203');
        db.raw.prepare('INSERT INTO giveaway_entries (giveaway_id,user_id) VALUES (1,?)').run(U);
        db.raw.prepare('INSERT INTO giveaway_entries (giveaway_id,user_id) VALUES (1,?)').run('100000000000000202');
    });
    const c = byId(buildRetentionPlan(file, { now: NOW }), 'giveaways.ended');
    assert.equal(c.potentiallyEligible, 1);
    assert.equal(c.blocked, 1);
    assert.match(c.note, /entradas associadas a sorteios elegíveis potenciais: 2/);
});

test('RP-13/RP-14: pending outbox lines blocked; invalid/future ages are unknown, never eligible', (t) => {
    const { dir, file } = buildFixture(t, (db) => {
        db.raw.prepare('INSERT INTO stats_mod (id,guild_id,moderator_id,alvo_id,acao,motivo,created_at,op_id) VALUES (1,?,?,?,\'warn\',\'x\',NULL,NULL)')
            .run(GA, '100000000000000203', U);
        db.raw.prepare('INSERT INTO stats_mod (id,guild_id,moderator_id,alvo_id,acao,motivo,created_at,op_id) VALUES (2,?,?,?,\'warn\',\'x\',?,NULL)')
            .run(GA, '100000000000000203', U, NOW + 365 * DAY);
    });
    const outbox = join(dir, 'audit-outbox.jsonl');
    writeFileSync(outbox, '{"opId":"x"}\n{"opId":"y"}\n', { mode: 0o600 });
    const plan = buildRetentionPlan(file, { now: NOW, outboxPath: outbox });
    const ob = byId(plan, 'outbox.pending');
    assert.equal(ob.total, 2);
    assert.equal(ob.blocked, 2);
    const stats = byId(plan, 'stats_mod');
    assert.equal(stats.potentiallyEligible, 0);
    assert.equal(stats.unknownAge, 2);
});

test('RP-17: legacy schema without jobs yields a plan (zeros + note), never a crash', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-retention-legacy-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'legacy.db');
    const { Database } = require('../dist/core/sqlite-adapter');
    const db = new Database(file);
    db.exec('CREATE TABLE warns (id INTEGER PRIMARY KEY, guild_id TEXT, user_id TEXT, moderator_id TEXT, reason TEXT, created_at INTEGER); PRAGMA user_version=1;');
    db.prepare('INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES (?,?,?,?,?)').run(GA, U, '100000000000000203', 'legado', NOW - 3000 * DAY);
    db.close();
    const plan = buildRetentionPlan(file, { now: NOW });
    assert.equal(plan.status, 'COMPLETED');
    assert.match(byId(plan, 'jobs.terminal').note, /legado/);
    assert.equal(byId(plan, 'warns').total, 1);
});

test('RP-18: active WAL yields INCONCLUSIVE (consistent read unavailable), never writes', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-retention-wal-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'sionix.db');
    const db = createStore(file);
    job(db, 'wal-job', 'pending', NOW);
    // sem checkpoint/close: WAL presente com conteúdo
    const plan = buildRetentionPlan(file, { now: NOW });
    assert.equal(plan.status, 'INCONCLUSIVE');
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();
    const after = buildRetentionPlan(file, { now: NOW });
    assert.equal(after.status, 'COMPLETED');
    assert.equal(byId(after, 'jobs.nonTerminal').total, 1);
});

test('RP-19/RP-20/RP-21: missing DB refuses; CLI refuses every destructive flag and env cannot activate apply', (t) => {
    const { dir, file } = buildFixture(t, (db) => job(db, 'j1', 'done', NOW - 200 * DAY, 'confirmed'));
    assert.throws(() => buildRetentionPlan(join(dir, 'inexistente.db'), { now: NOW }), /SB-RET-002/);
    const cli = join(__dirname, '..', 'dist', 'retention-plan.js');
    for (const flag of ['apply', '--apply', '--force', '--execute', '--purge']) {
        const r = spawnSync(process.execPath, [cli, '--db', file, flag], { encoding: 'utf8', timeout: 30000 });
        assert.notEqual(r.status, 0, flag);
        assert.match(r.stderr, /SB-RET-001/);
    }
    const envAttempt = spawnSync(process.execPath, [cli, '--db', file, 'apply'], {
        encoding: 'utf8', timeout: 30000,
        env: { ...process.env, SIONIX_RETENTION_APPLY: '1', RETENTION_FORCE: '1' },
    });
    assert.notEqual(envAttempt.status, 0);
    assert.match(envAttempt.stderr, /SB-RET-001/);
    assert.equal(byId(buildRetentionPlan(file, { now: NOW }), 'jobs.terminal').total, 1, 'nada foi removido');
});

test('RP-22: operational data and outbox are byte-identical after planning (CLI --out)', (t) => {
    const { dir, file } = buildFixture(t, (db) => job(db, 'old', 'done', NOW - 200 * DAY, 'confirmed'));
    const outbox = join(dir, 'audit-outbox.jsonl');
    writeFileSync(outbox, '{"opId":"keep-me"}\n', { mode: 0o600 });
    const dbBefore = hash(file);
    const obBefore = hash(outbox);
    const cli = join(__dirname, '..', 'dist', 'retention-plan.js');
    const out = join(dir, 'relatorio.json');
    const r = spawnSync(process.execPath, [cli, '--db', file, '--now', new Date(NOW).toISOString(), '--outbox', outbox, '--out', out], { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(hash(file), dbBefore);
    assert.equal(hash(outbox), obBefore);
    const report = JSON.parse(readFileSync(out, 'utf8'));
    assert.equal(report.status, 'COMPLETED');
    assert.ok(!JSON.stringify(report).includes(U));
    assert.equal(byId(report, 'jobs.terminal').potentiallyEligible, 1);
    // destino existente é recusado (wx): nunca sobrescreve relatório anterior
    const again = spawnSync(process.execPath, [cli, '--db', file, '--out', out], { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(again.status, 0);
    assert.ok(existsSync(out));
});

test('RP-24: invalid --now is refused without touching the database', (t) => {
    const { file } = buildFixture(t);
    const cli = join(__dirname, '..', 'dist', 'retention-plan.js');
    const before = hash(file);
    const r = spawnSync(process.execPath, [cli, '--db', file, '--now', 'nao-e-data'], { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /SB-RET-002/);
    assert.equal(hash(file), before);
});

test('RP-25: legacy reminders table is classified as review (never eligible, never crashing without the table)', (t) => {
    const { file } = buildFixture(t, (db) => {
        db.raw.prepare('INSERT INTO reminders (id,user_id,channel_id,guild_id,mensagem,expires_at) VALUES (1,?,\'C1\',?, \'legado\', ?)')
            .run(U, GA, NOW - 500 * DAY);
    });
    const plan = buildRetentionPlan(file, { now: NOW });
    const c = byId(plan, 'reminders.legacy');
    assert.equal(c.total, 1);
    assert.equal(c.review, 1);
    assert.equal(c.potentiallyEligible, 0);
});
