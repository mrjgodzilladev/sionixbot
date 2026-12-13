// GOV-017A Onda 3: Privacy Executor administrativo — validação EXCLUSIVA
// sobre fixtures sintéticas em diretórios temporários. Nenhum teste toca a
// instalação real (data/), nenhum banco real é registrado como fixture e
// nenhuma exclusão real é executada para provar proteção (PE-25/26 usam
// cópias sintéticas próprias sob o mesmo desenho de confinamento).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { chmodSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { Database } = require('../dist/core/sqlite-adapter');
const { collectCategoryCounts } = require('../dist/core/privacy-plan');
const { buildExecutorPlan, applyExecutorPlan } = require('../dist/core/privacy-executor');
const { acquireInstanceLock } = require('../dist/core/instance-lock');
const { copyDatabase, restoreDatabase } = require('../dist/core/sqlite-backup');

const GA = '100000000000000101';
const GB = '100000000000000102';
const U = '100000000000000201';
const V = '100000000000000202';
const M = '100000000000000203';
const NOW = 1700000000000;

function buildFixture(t, opts = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-executor-'));
    t.after(() => { try { chmodSync(dir, 0o700); } catch { /* ok */ } rmSync(dir, { recursive: true, force: true }); });
    const file = join(dir, 'sionix.db');
    const db = createStore(file);
    const ins = (sql, ...v) => db.raw.prepare(sql).run(...v);
    ins('INSERT INTO warns (id,guild_id,user_id,moderator_id,reason,created_at) VALUES (1,?,?,?,?,?)', GA, U, M, 'spam', NOW);
    ins('INSERT INTO warns (id,guild_id,user_id,moderator_id,reason,created_at) VALUES (2,?,?,?,?,?)', GA, U, M, 'spam2', NOW + 1);
    ins('INSERT INTO warns (id,guild_id,user_id,moderator_id,reason,created_at) VALUES (3,?,?,?,?,?)', GA, V, U, 'moderado pelo titular', NOW + 2);
    ins('INSERT INTO stats_mod (id,guild_id,moderator_id,alvo_id,acao,motivo,created_at,op_id) VALUES (1,?,?,?,?,?,?,NULL)', GA, M, U, 'ban', 'x', NOW);
    ins('INSERT INTO stats_mod (id,guild_id,moderator_id,alvo_id,acao,motivo,created_at,op_id) VALUES (2,?,?,?,?,?,?,NULL)', GA, U, V, 'kick', 'x', NOW + 2);
    ins('INSERT INTO tickets (id,guild_id,channel_id,user_id,category,status,created_at,closed_at,closed_by,close_reason) VALUES (1,?,\'C1\',?,\'Suporte\',\'aberto\',?,NULL,NULL,NULL)', GA, U, NOW);
    db.raw.prepare("INSERT INTO tickets (id,guild_id,channel_id,user_id,category,status,created_at,closed_at,closed_by,close_reason) VALUES (2,?,'C2',?,'Suporte','fechado',?,?,?,'ok')")
        .run(GA, U, NOW, NOW + 5, M);
    db.raw.prepare("INSERT INTO tickets (id,guild_id,channel_id,user_id,category,status,created_at,closed_at,closed_by,close_reason) VALUES (3,?,'C3',?,'Suporte','fechado',?,?,?,'ok')")
        .run(GA, V, NOW, NOW + 6, U);
    ins('INSERT INTO afk (guild_id,user_id,reason,since) VALUES (?,?,?,?)', GA, U, 'ausente', NOW);
    ins('INSERT INTO suggestions (id,guild_id,channel_id,message_id,author_id,content,anonymous,upvotes,downvotes,created_at) VALUES (1,?,\'C1\',\'S1\',?, ?,0,1,0,?)', GA, U, 'sugestao do titular', NOW);
    ins('INSERT INTO suggestions (id,guild_id,channel_id,message_id,author_id,content,anonymous,upvotes,downvotes,created_at) VALUES (2,?,\'C1\',\'S2\',?, ?,0,0,0,?)', GA, V, 'sugestao de terceiro', NOW);
    ins('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (1,?,\'up\')', V);
    ins('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (1,?,\'up\')', U);
    ins('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (2,?,\'up\')', U);
    ins('INSERT INTO polls (id,guild_id,channel_id,message_id,question,options,created_at) VALUES (1,?,\'C1\',\'P1\',?,\'["a"]\',?)', GA, 'pergunta do titular', NOW);
    ins('INSERT INTO polls (id,guild_id,channel_id,message_id,question,options,created_at) VALUES (2,?,\'C1\',\'P2\',?,\'["a"]\',?)', GA, 'pergunta de terceiro', NOW);
    ins('INSERT INTO poll_votes (poll_id,user_id,option_index) VALUES (1,?,0)', V);
    ins('INSERT INTO poll_votes (poll_id,user_id,option_index) VALUES (1,?,0)', U);
    ins('INSERT INTO poll_votes (poll_id,user_id,option_index) VALUES (2,?,0)', U);
    ins('INSERT INTO giveaways (id,guild_id,channel_id,message_id,prize,winners,ends_at,ended,host_id,draw_seed) VALUES (1,?,\'C1\',\'G1\',?,1,?,0,?,?)', GA, 'premio do titular', NOW + 9999, U, 'seed-sintetico');
    ins('INSERT INTO giveaways (id,guild_id,channel_id,message_id,prize,winners,ends_at,ended,host_id,draw_seed) VALUES (2,?,\'C1\',\'G2\',?,1,?,0,?,?)', GA, 'premio de terceiro', NOW + 9999, V, 'seed2');
    ins('INSERT INTO giveaway_entries (giveaway_id,user_id) VALUES (1,?)', V);
    ins('INSERT INTO giveaway_entries (giveaway_id,user_id) VALUES (1,?)', U);
    ins('INSERT INTO giveaway_entries (giveaway_id,user_id) VALUES (2,?)', U);
    ins('INSERT INTO jobs (id,guild_id,kind,payload,status,due_at,attempts,lease_until,outcome) VALUES (?,?,?,?,?,?,?,?,?)',
        'job-done', GA, 'reminder', JSON.stringify({ userId: U, message: 'texto pessoal terminado' }), 'done', NOW - 1000, 1, null, 'confirmed');
    ins('INSERT INTO jobs (id,guild_id,kind,payload,status,due_at,attempts,lease_until,outcome) VALUES (?,?,?,?,?,?,?,?,?)',
        'job-failed', GA, 'reminder', JSON.stringify({ userId: U, message: 'texto pessoal falho', channelId: 'C9' }), 'failed', NOW - 500, 5, null, 'gave_up');
    ins('INSERT INTO jobs (id,guild_id,kind,payload,status,due_at,attempts,lease_until,outcome) VALUES (?,?,?,?,?,?,?,?,?)',
        'job-other', GA, 'reminder', JSON.stringify({ userId: V, message: 'de terceiro' }), 'done', NOW - 100, 1, null, 'confirmed');
    if (opts.pendingJob) {
        ins('INSERT INTO jobs (id,guild_id,kind,payload,status,due_at,attempts,lease_until,outcome) VALUES (?,?,?,?,?,?,?,?,?)',
            'job-pend', GA, 'reminder', JSON.stringify({ userId: U, message: 'pendente' }), 'pending', NOW, 0, null, null);
    }
    if (opts.tempban) {
        ins('INSERT INTO tempbans (id,guild_id,user_id,moderator_id,reason,unban_at) VALUES (1,?,?,?,?,?)', GA, U, M, 'temp', NOW + 99999);
    }
    // outra comunidade: mesmo usuário intocado
    ins('INSERT INTO warns (id,guild_id,user_id,moderator_id,reason,created_at) VALUES (10,?,?,?,?,?)', GB, U, M, 'outra guild', NOW);
    ins('INSERT INTO afk (guild_id,user_id,reason,since) VALUES (?,?,?,?)', GB, U, 'gb', NOW);
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();
    return { dir, file };
}

const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const planFor = (file, extra = {}) => buildExecutorPlan(file, { guildId: GA, userId: U, ...extra });
const applyPlan = (file, plan, extra = {}) => applyExecutorPlan(file, plan, { confirmHash: plan.stateHash, ...extra });

function countsOf(file) {
    const db = new Database(file, { readOnly: true });
    try {
        const c = collectCategoryCounts(db, GA, U);
        c['giveaways.hostRowAlvo'] = db.prepare('SELECT alvo_id a FROM stats_mod WHERE guild_id=? AND moderator_id=?').get(GA, U)?.a;
        c['stats.opIdPreserved'] = db.prepare("SELECT count(*) c FROM stats_mod WHERE guild_id=? AND op_id='op-sintetico-1'").get(GA).c;
        return c;
    } finally { db.close(); }
}

test('PE-01/31: planning mutates no operational data and classifies Discord as external', (t) => {
    const { file } = buildFixture(t);
    const before = hash(file);
    const plan = planFor(file);
    assert.equal(hash(file), before);
    const byId = Object.fromEntries(plan.categories.map(c => [c.id, c]));
    assert.equal(byId['discord.external'].action, 'EXTERNAL');
    assert.equal(byId['discord.external'].count, null);
    assert.equal(byId['warns.target'].count, 2);
    assert.equal(byId['jobs.terminalUser'].count, 2);
    assert.deepEqual(plan.impediments, []);
    assert.match(plan.stateHash, /^[0-9a-f]{64}$/);
});

test('PE-02: nonexistent user yields a legitimate empty plan and NO_OP', (t) => {
    const { file } = buildFixture(t);
    const ghost = '100000000000000299';
    const plan = buildExecutorPlan(file, { guildId: GA, userId: ghost });
    const receipt = applyExecutorPlan(file, plan, { confirmHash: plan.stateHash });
    assert.equal(receipt.status, 'NO_OP');
    assert.equal(receipt.alreadyApplied, false);
});

test('PE-03/04/05/06/07/08/10/11: scoped apply preserves other guild, third parties and shared records', (t) => {
    const { file } = buildFixture(t);
    // op_id de idempotência deve sobreviver à desvinculação (PE-11)
    const db0 = new Database(file);
    db0.prepare("INSERT INTO stats_mod (id,guild_id,moderator_id,alvo_id,acao,motivo,created_at,op_id) VALUES (99,?,?,?,'warn','x',?,'op-sintetico-1')").run(GA, M, U, NOW);
    db0.close();
    const plan = planFor(file);
    const receipt = applyPlan(file, plan);
    assert.equal(receipt.status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    const after = countsOf(file);
    for (const id of ['warns.target', 'warns.moderator', 'stats.target', 'stats.moderator', 'tickets.owner', 'tickets.closedBy', 'afk.user', 'suggestions.author', 'suggestions.receivedVotes', 'suggestionVotes.user', 'pollVotes.user', 'giveawayEntries.user', 'jobs.terminalUser']) {
        assert.equal(after[id], 0, `${id} zerado`);
    }
    assert.equal(after['giveaways.host'], 0, 'host desvinculado (contagem por titular)');
    assert.equal(after['stats.opIdPreserved'], 1, 'op_id preservado');
    const db = new Database(file, { readOnly: true });
    try {
        // outra guild intacta (PE-04)
        assert.equal(db.prepare('SELECT count(*) c FROM warns WHERE guild_id=? AND user_id=?').get(GB, U).c, 1);
        assert.equal(db.prepare('SELECT count(*) c FROM afk WHERE guild_id=?').get(GB).c, 1);
        // terceiros intactos (PE-05)
        assert.equal(db.prepare('SELECT count(*) c FROM suggestions WHERE author_id=?').get(V).c, 1);
        assert.equal(db.prepare('SELECT count(*) c FROM poll_votes WHERE user_id=?').get(V).c, 1);
        assert.equal(db.prepare('SELECT host_id h FROM giveaways WHERE id=2').get().h, V);
        // compartilhado preservado e desvinculado (PE-08)
        const g1 = db.prepare('SELECT host_id,prize FROM giveaways WHERE id=1').get();
        assert.equal(g1.host_id, 'anonimizado');
        assert.equal(db.prepare('SELECT count(*) c FROM giveaway_entries WHERE giveaway_id=1').get().c, 1, 'entrada de terceiro preservada');
        // jobs: done removido, failed minimizado, de terceiro intacto (PE-10)
        assert.equal(db.prepare("SELECT count(*) c FROM jobs WHERE id='job-done'").get().c, 0);
        const failed = db.prepare("SELECT payload FROM jobs WHERE id='job-failed'").get();
        const fp = JSON.parse(failed.payload);
        assert.equal(fp.userId, 'anonimizado');
        assert.ok(!('message' in fp) && !('channelId' in fp));
        assert.equal(db.prepare("SELECT count(*) c FROM jobs WHERE id='job-other' AND json_extract(payload,'$.userId')=?").get(V).c, 1);
        // texto livre do alvo some com a linha; motivos de terceiros permanecem (PE-07/PRIV-01)
        assert.equal(db.prepare('SELECT count(*) c FROM warns WHERE id=1').get().c, 0);
        assert.equal(db.prepare('SELECT reason r FROM warns WHERE id=3').get().r, 'moderado pelo titular');
    } finally { db.close(); }
    // recibo minimizado (PE-32): sem conteúdo bruto
    const text = JSON.stringify(receipt);
    assert.ok(!text.includes('sugestao do titular') && !text.includes('texto pessoal'));
    assert.ok(!JSON.stringify(Object.keys(receipt)).includes('reason'));
});

test('PE-09/PRIV-08: pending job blocks application without any mutation', (t) => {
    const { file } = buildFixture(t, { pendingJob: true });
    const plan = planFor(file);
    assert.ok(plan.impediments.includes('jobs.pendingUser'));
    const before = hash(file);
    const receipt = applyPlan(file, plan);
    assert.equal(receipt.status, 'BLOCKED');
    assert.ok(receipt.impediments.includes('jobs.pendingUser'));
    assert.equal(hash(file), before);
});

test('PRIV-08: tempban blocks application (operational review, never auto-cancelled)', (t) => {
    const { file } = buildFixture(t, { tempban: true });
    const receipt = applyPlan(file, planFor(file));
    assert.equal(receipt.status, 'BLOCKED');
    assert.ok(receipt.impediments.includes('tempbans.user'));
});

test('PE-12/PRIV-03: pending outbox lines for the subject block application; outbox untouched', (t) => {
    const { dir, file } = buildFixture(t);
    const outboxPath = join(dir, 'audit-outbox.jsonl');
    const line = JSON.stringify({ opId: 'op-outbox-1', guildId: GA, moderatorId: M, targetId: U, action: 'warn', reason: 'pendente', at: NOW }) + '\n';
    writeFileSync(outboxPath, line, { mode: 0o600 });
    const plan = planFor(file, { outboxPath });
    assert.ok(plan.impediments.includes('outbox.matches'));
    const receipt = applyPlan(file, plan, { outboxPath });
    assert.equal(receipt.status, 'BLOCKED');
    assert.ok(receipt.impediments.includes('outbox.matches'));
    assert.equal(readFileSync(outboxPath, 'utf8'), line, 'outbox jamais é apagada/reordenada pelo executor');
});

test('PE-13: occupied outbox directory guard refuses a second writer (SB-LOCK-003)', (t) => {
    const { dir, file } = buildFixture(t);
    const outboxDir = join(dir, 'outbox-ext');
    const { mkdirSync } = require('node:fs');
    mkdirSync(outboxDir, { recursive: true });
    const outboxPath = join(outboxDir, 'audit-outbox.jsonl');
    const plan = planFor(file, { outboxPath });
    const held = acquireInstanceLock(outboxDir);
    assert.ok(held);
    try {
        assert.throws(() => applyPlan(file, plan, { outboxPath }), /SB-LOCK-003/);
    } finally { held.release(); }
});

test('PE-14: tampered plan is refused (unknown field SB-PRIVACY-003; altered count goes stale)', (t) => {
    const { file } = buildFixture(t);
    const plan = planFor(file);
    const tampered = JSON.parse(JSON.stringify(plan));
    tampered.forceDeleteEverything = true;
    assert.throws(() => applyExecutorPlan(file, tampered, { confirmHash: tampered.stateHash }), /SB-PRIVACY-003/);
    const altered = JSON.parse(JSON.stringify(plan));
    altered.categories.find(c => c.id === 'warns.target').count = 999;
    // operações são derivadas internamente, mas o estado não confere -> stale
    assert.throws(() => applyExecutorPlan(file, altered, { confirmHash: altered.stateHash }), /SB-PRIVACY-003/);
});

test('PE-15/16/PRIV-06: stale plan refused when counts change AND when only content changes', (t) => {
    const a = buildFixture(t);
    const planA = planFor(a.file);
    const dbA = new Database(a.file);
    dbA.prepare('INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES (?,?,?,?,?)').run(GA, U, M, 'novo', NOW + 9);
    dbA.close();
    assert.throws(() => applyPlan(a.file, planA), /SB-PRIVACY-006/);

    const b = buildFixture(t);
    const planB = planFor(b.file);
    const dbB = new Database(b.file);
    dbB.prepare('UPDATE warns SET reason=? WHERE id=1').run('motivo trocado com mesma contagem');
    dbB.close();
    assert.throws(() => applyPlan(b.file, planB), /SB-PRIVACY-006/);
});

test('PE-17: incompatible schema version is refused', (t) => {
    const { file } = buildFixture(t);
    const db = new Database(file);
    db.exec('PRAGMA user_version = 3');
    db.close();
    assert.throws(() => planFor(file), /SB-PRIVACY-002/);
});

test('PE-18: plan bound to another installation is refused', (t) => {
    const a = buildFixture(t);
    const b = buildFixture(t);
    const planA = planFor(a.file);
    assert.throws(() => applyPlan(b.file, planA), /SB-PRIVACY-006/);
});

test('PE-19/20: injected mid-transaction failure rolls back integrally', (t) => {
    const { file } = buildFixture(t);
    const beforeCounts = countsOf(file);
    const receipt = applyPlan(file, planFor(file), { failAfter: 2 });
    assert.equal(receipt.status, 'FAILED_ROLLED_BACK');
    assert.deepEqual(countsOf(file), beforeCounts);
});

test('PE-21: legitimate reapplication is NO_OP alreadyApplied (state revalidation, not count trick)', (t) => {
    const { file } = buildFixture(t);
    const plan = planFor(file);
    assert.equal(applyPlan(file, plan).status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    const again = applyPlan(file, plan);
    assert.equal(again.status, 'NO_OP');
    assert.equal(again.alreadyApplied, true);
});

test('PE-22: reapplication after external change is stale, never alreadyApplied', (t) => {
    const { file } = buildFixture(t);
    const plan = planFor(file);
    applyPlan(file, plan);
    const db = new Database(file);
    db.prepare('INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES (?,?,?,?,?)').run(GA, U, M, 'recriado depois', NOW + 50);
    db.close();
    assert.throws(() => applyPlan(file, plan), /SB-PRIVACY-006/);
});

test('PE-23/24: active runtime lock and concurrent executor are refused (SB-LOCK-001)', (t) => {
    const { dir, file } = buildFixture(t);
    const plan = planFor(file);
    const held = acquireInstanceLock(dir);
    assert.ok(held);
    try {
        assert.throws(() => applyPlan(file, plan), /SB-LOCK-001/);
    } finally { held.release(); }
});

test('PE-25/PRIV-04: backup restore reintroduces data; replan+reapply removes it again', async (t) => {
    const { dir, file } = buildFixture(t);
    const backupFile = join(dir, 'backup.db');
    const src = new Database(file, { readOnly: true });
    await copyDatabase(src, backupFile);
    src.close();
    const first = applyPlan(file, planFor(file));
    assert.equal(first.status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    assert.equal(countsOf(file)['warns.target'], 0);
    rmSync(file, { force: true });
    for (const side of [`${file}-wal`, `${file}-shm`]) rmSync(side, { force: true });
    await restoreDatabase(backupFile, file);
    assert.equal(countsOf(file)['warns.target'], 2, 'restore reintroduziu (limitação demonstrada)');
    const second = applyPlan(file, planFor(file));
    assert.equal(second.status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    assert.equal(countsOf(file)['warns.target'], 0);
});

test('PE-26: symlink to the fixture DB resolves to the real lock domain', (t) => {
    const { dir, file } = buildFixture(t);
    const linkDir = mkdtempSync(join(tmpdir(), 'sionixbot-executor-link-'));
    t.after(() => rmSync(linkDir, { recursive: true, force: true }));
    const link = join(linkDir, 'alias.db');
    symlinkSync(file, link);
    const plan = planFor(link);
    const receipt = applyPlan(link, plan);
    assert.equal(receipt.status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    assert.ok(existsSync(join(dir, '.sionix.lock.db')), 'lock criado no diretório real');
    assert.ok(!existsSync(join(linkDir, '.sionix.lock.db')), 'nada criado no diretório do atalho');
    assert.equal(countsOf(file)['warns.target'], 0);
});

test('PE-27: storage failure (read-only directory) refuses with SB-LOCK-002 and mutates nothing', (t) => {
    if (process.platform === 'win32') { t.skip('permissões POSIX'); return; }
    if (typeof process.geteuid === 'function' && process.geteuid() === 0) { t.skip('root ignora bits de permissão'); return; }
    const { dir, file } = buildFixture(t);
    const plan = planFor(file);
    chmodSync(dir, 0o500);
    try {
        assert.throws(() => applyPlan(file, plan), /SB-LOCK-002/);
    } finally { chmodSync(dir, 0o700); }
    assert.equal(countsOf(file)['warns.target'], 2);
});

test('PE-28: abrupt process exit mid-transaction leaves the database intact (journal recovery)', (t) => {
    const { file } = buildFixture(t);
    const code = `
        const { Database } = require(${JSON.stringify(join(__dirname, '..', 'dist', 'core', 'sqlite-adapter.js'))});
        const db = new Database(${JSON.stringify(file)});
        db.exec('BEGIN IMMEDIATE');
        db.prepare('DELETE FROM warns WHERE guild_id=? AND user_id=?').run(${JSON.stringify(GA)}, ${JSON.stringify(U)});
        process.exit(42);
    `;
    const child = spawnSync(process.execPath, ['-e', code], { encoding: 'utf8', timeout: 30000 });
    assert.equal(child.status, 42);
    const db = new Database(file);
    try {
        assert.equal(db.prepare('PRAGMA quick_check(1)').get().quick_check, 'ok');
        assert.equal(db.prepare('SELECT count(*) c FROM warns WHERE guild_id=? AND user_id=?').get(GA, U).c, 2, 'rollback por journal: nada foi aplicado');
    } finally { db.close(); }
});

test('PE-33: receipts and errors never echo free-text content or credential-like strings', (t) => {
    const { file } = buildFixture(t);
    const db = new Database(file);
    db.prepare('INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES (?,?,?,?,?)')
        .run(GA, U, M, 'Bot FAKE-TOKEN-CANARY-0123456789abcdef', NOW + 7);
    db.close();
    const receipt = applyPlan(file, planFor(file));
    assert.equal(receipt.status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    assert.ok(!JSON.stringify(receipt).includes('FAKE-TOKEN-CANARY'));
});

test('confirmation is mandatory and exact (SB-PRIVACY-004); CLI refuses --force', (t) => {
    const { dir, file } = buildFixture(t);
    const plan = planFor(file);
    assert.throws(() => applyExecutorPlan(file, plan, { confirmHash: '0'.repeat(64) }), /SB-PRIVACY-004/);
    assert.throws(() => applyExecutorPlan(file, plan, {}), /SB-PRIVACY-004/);
    const cli = join(__dirname, '..', 'dist', 'privacy-executor.js');
    const forced = spawnSync(process.execPath, [cli, 'apply', '--force', '--db', file], { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(forced.status, 0);
    assert.match(forced.stderr, /SB-PRIVACY-003/);
    const planFile = join(dir, 'plano.json');
    writeFileSync(planFile, JSON.stringify(plan));
    const noConfirm = spawnSync(process.execPath, [cli, 'apply', '--db', file, '--guild', GA, '--user', U, '--plan', planFile], { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(noConfirm.status, 0);
    assert.match(noConfirm.stderr, /SB-PRIVACY-004/);
});

test('PE-34: bot/Studio/Discord surfaces never import the executor', () => {
    const roots = ['src/index.js', 'src/web', 'src/commands'];
    const readAll = (p) => {
        const { statSync, readdirSync } = require('node:fs');
        if (statSync(p).isDirectory()) return readdirSync(p).map(f => readAll(join(p, f))).join('\n');
        return readFileSync(p, 'utf8');
    };
    for (const r of roots) {
        const text = readAll(join(__dirname, '..', r));
        assert.ok(!text.includes('privacy-executor'), `${r} não pode referenciar o executor`);
        assert.ok(!text.includes('privacy-executor'.replace('-', '-')), r);
    }
});

test('PE-35: production CLI modules require only Node builtins and local modules', () => {
    for (const mod of ['dist/privacy-executor.js', 'dist/retention-plan.js', 'dist/core/privacy-executor.js', 'dist/core/retention-plan.js']) {
        const text = readFileSync(join(__dirname, '..', mod), 'utf8');
        const reqs = [...text.matchAll(/require\('([^']+)'\)/g)].map(m => m[1]);
        for (const r of reqs) {
            assert.ok(r.startsWith('node:') || r.startsWith('.'), `${mod} requer ${r} (fora do esperado)`);
        }
    }
});

test('ALTA-A1 regression: failed softban-shaped job payload is rebuilt by allowlist (no motivo/moderatorId/nested keys survive)', (t) => {
    const { file } = buildFixture(t);
    const db = new Database(file);
    db.prepare('INSERT INTO jobs (id,guild_id,kind,payload,status,due_at,attempts,lease_until,outcome) VALUES (?,?,?,?,?,?,?,?,?)')
        .run('job-softban-failed', GA, 'tempban', JSON.stringify({
            userId: U, moderatorId: M, motivo: 'TEXTO-LIVRE-DO-TITULAR-123',
            softbanRecovery: true, channelId: 'C9', messageId: 'MSG1', nested: { segredo: 'x' },
        }), 'failed', NOW - 100, 5, null, 'unban_failed');
    db.close();
    const receipt = applyPlan(file, planFor(file));
    assert.equal(receipt.status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    const db2 = new Database(file, { readOnly: true });
    try {
        const payload = JSON.parse(db2.prepare("SELECT payload FROM jobs WHERE id='job-softban-failed'").get().payload);
        assert.deepEqual(payload, { userId: 'anonimizado' }, 'payload reconstruído só com o marcador');
        assert.ok(!JSON.stringify(payload).includes('TEXTO-LIVRE'));
    } finally { db2.close(); }
});

test('ALTA-A2 regression: legacy reminders rows are inventoried and deleted by scope', (t) => {
    const { file } = buildFixture(t);
    const db = new Database(file);
    const ins = (id, guild, user, msg) => db.prepare('INSERT INTO reminders (id,user_id,channel_id,guild_id,mensagem,expires_at) VALUES (?,?,?,?,?,?)')
        .run(id, user, 'C1', guild, msg, NOW + 1000);
    ins(501, GA, U, 'lembrete legado do titular');
    ins(502, GB, U, 'outra guild');
    ins(503, GA, V, 'de terceiro');
    db.close();
    const plan = planFor(file);
    const cat = plan.categories.find(c => c.id === 'reminders.user');
    assert.equal(cat.count, 1);
    assert.equal(cat.action, 'DELETE');
    const receipt = applyPlan(file, plan);
    assert.equal(receipt.status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    const db2 = new Database(file, { readOnly: true });
    try {
        assert.equal(db2.prepare('SELECT count(*) c FROM reminders WHERE guild_id=? AND user_id=?').get(GA, U).c, 0);
        assert.equal(db2.prepare('SELECT count(*) c FROM reminders WHERE guild_id=?').get(GB).c, 1, 'outra guild preservada');
        assert.equal(db2.prepare('SELECT count(*) c FROM reminders WHERE user_id=?').get(V).c, 1, 'terceiro preservado');
    } finally { db2.close(); }
});

test('moderator dimension: pending softban job moderated by the subject blocks; terminal moderator jobs are minimized', (t) => {
    const { file } = buildFixture(t);
    const db = new Database(file);
    db.prepare('INSERT INTO jobs (id,guild_id,kind,payload,status,due_at,attempts,lease_until,outcome) VALUES (?,?,?,?,?,?,?,?,?)')
        .run('job-softban-pend', GA, 'tempban', JSON.stringify({ userId: V, moderatorId: U, softbanRecovery: true }), 'pending', NOW, 1, null, null);
    db.close();
    const plan = planFor(file);
    assert.ok(plan.impediments.includes('jobs.pendingModerator'));
    assert.equal(applyPlan(file, plan).status, 'BLOCKED');
});

test('MEDIA-B1 regression: forged action and truncated category set are refused (SB-PRIVACY-003)', (t) => {
    const { file } = buildFixture(t);
    const plan = planFor(file);
    const forged = JSON.parse(JSON.stringify(plan));
    forged.categories.find(c => c.id === 'giveaways.host').action = 'RETAIN';
    assert.throws(() => applyExecutorPlan(file, forged, { confirmHash: forged.stateHash }), /SB-PRIVACY-003/);
    const truncated = JSON.parse(JSON.stringify(plan));
    truncated.categories = truncated.categories.filter(c => c.id === 'discord.external');
    assert.throws(() => applyExecutorPlan(file, truncated, { confirmHash: truncated.stateHash }), /SB-PRIVACY-003/);
    const noHash = JSON.parse(JSON.stringify(plan));
    noHash.categories.find(c => c.id === 'warns.target').rowHash = null;
    assert.throws(() => applyExecutorPlan(file, noHash, { confirmHash: noHash.stateHash }), /SB-PRIVACY-003/);
});

test('V4-017A-01: suggestion fixture — third-party votes preserved on deidentified shell, counters adjusted, other guild intact', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-sugg-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'sionix.db');
    const U1 = '100000000000000301';
    const U2 = '100000000000000302';
    const db = createStore(file);
    const ins = (sql, ...v) => db.raw.prepare(sql).run(...v);
    // Guild A: sugestão do titular com votos T/U1/U2; sugestão de U1 votada por T.
    ins('INSERT INTO suggestions (id,guild_id,channel_id,message_id,author_id,content,anonymous,upvotes,downvotes,created_at) VALUES (1,?,\'C1\',\'S-T\',?, \'texto pessoal do titular\',0,2,1,?)', GA, U, NOW);
    ins('INSERT INTO suggestions (id,guild_id,channel_id,message_id,author_id,content,anonymous,upvotes,downvotes,created_at) VALUES (2,?,\'C1\',\'S-U1\',?, \'sugestão de terceiro\',0,1,0,?)', GA, U1, NOW);
    ins('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (1,?,\'up\')', U);
    ins('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (1,?,\'up\')', U1);
    ins('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (1,?,\'down\')', U2);
    ins('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (2,?,\'up\')', U);
    // Guild B: equivalente intocado.
    ins('INSERT INTO suggestions (id,guild_id,channel_id,message_id,author_id,content,anonymous,upvotes,downvotes,created_at) VALUES (3,?,\'C1\',\'S-B\',?, \'outra guild\',0,1,0,?)', GB, U, NOW);
    ins('INSERT INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (3,?,\'up\')', U1);
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();

    const plan = planFor(file);
    const byId = Object.fromEntries(plan.categories.map(c => [c.id, c]));
    assert.equal(byId['suggestions.author'].action, 'DEIDENTIFY_LIMITED_REVIEW');
    assert.equal(byId['suggestions.author'].count, 1);
    assert.equal(byId['suggestions.receivedVotes'].action, 'RETAIN_REVIEW');
    assert.equal(byId['suggestions.receivedVotes'].count, 3, 'votos sobre a sugestão dele (incl. o próprio)');

    const receipt = applyPlan(file, plan);
    assert.equal(receipt.status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    assert.ok(receipt.reviewCategories.includes('suggestions.author'));

    const after = new Database(file, { readOnly: true });
    try {
        const shell = after.prepare('SELECT author_id,content,upvotes,downvotes FROM suggestions WHERE id=1').get();
        assert.equal(shell.author_id, 'anonimizado', 'autoria desvinculada');
        assert.ok(!shell.content.includes('texto pessoal'), 'conteúdo do titular removido');
        assert.equal(shell.upvotes, 1, 'contador ajustado (só o voto do titular saiu)');
        assert.equal(shell.downvotes, 1);
        const voters = after.prepare('SELECT user_id FROM suggestion_votes WHERE suggestion_id=1 ORDER BY user_id').all().map(r => r.user_id);
        assert.deepEqual(voters, [U1, U2].sort(), 'votos de terceiros preservados; do titular removido');
        // Sugestão de U1: autoria/conteúdo intactos; voto do titular removido e contador ajustado.
        const other = after.prepare('SELECT author_id,content,upvotes FROM suggestions WHERE id=2').get();
        assert.equal(other.author_id, U1);
        assert.equal(other.content, 'sugestão de terceiro');
        assert.equal(other.upvotes, 0);
        assert.equal(after.prepare('SELECT count(*) c FROM suggestion_votes WHERE user_id=?').get(U).c, 0);
        // Guild B intacta.
        const gb = after.prepare('SELECT author_id,content,upvotes FROM suggestions WHERE id=3').get();
        assert.equal(gb.author_id, U);
        assert.equal(gb.content, 'outra guild');
        assert.equal(after.prepare('SELECT count(*) c FROM suggestion_votes WHERE suggestion_id=3').get().c, 1);
        assert.equal(after.prepare('PRAGMA quick_check(1)').get().quick_check, 'ok');
    } finally { after.close(); }

    // Reaplicação legítima: NO_OP alreadyApplied (estado revalidado).
    const again = applyPlan(file, plan);
    assert.equal(again.status, 'NO_OP');
    assert.equal(again.alreadyApplied, true);
});

test('V4-017A-01 rollback: injected failure preserves suggestion, all votes and counters', (t) => {
    const { file } = buildFixture(t);
    const before = countsOf(file);
    const receipt = applyPlan(file, planFor(file), { failAfter: 1 });
    assert.equal(receipt.status, 'FAILED_ROLLED_BACK');
    assert.deepEqual(countsOf(file), before);
    const db = new Database(file, { readOnly: true });
    try {
        const s = db.prepare('SELECT author_id,content FROM suggestions WHERE guild_id=? AND author_id=?').get(GA, U);
        assert.ok(s && s.content.includes('sugestao'), 'sugestão intacta após rollback');
    } finally { db.close(); }
});

test('RE-09/04: old plan refused on restored database in another installation directory', async (t) => {
    const { dir, file } = buildFixture(t);
    const backupFile = join(dir, 'backup-pre.db');
    const src = new Database(file, { readOnly: true });
    await copyDatabase(src, backupFile);
    src.close();
    const oldPlan = planFor(file);
    assert.equal(applyPlan(file, oldPlan).status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    // Restore para um diretório NOVO (outra identidade de instalação):
    const dir2 = mkdtempSync(join(tmpdir(), 'sionixbot-restore-novo-'));
    t.after(() => rmSync(dir2, { recursive: true, force: true }));
    const restored = join(dir2, 'sionix.db');
    await restoreDatabase(backupFile, restored);
    assert.throws(() => applyPlan(restored, oldPlan), /SB-PRIVACY-006/);
    // Plano novo nesse diretório aplica normalmente:
    assert.equal(applyPlan(restored, planFor(restored)).status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
});

test('RE-10/11: a receipt can never act as a plan (SB-PRIVACY-003), and applying without a receipt file works', (t) => {
    const { dir, file } = buildFixture(t);
    const plan = planFor(file);
    const receipt = applyPlan(file, plan);
    assert.match(receipt.installIdHash || '', /^[0-9a-f]{64}$/);
    assert.throws(
        () => applyExecutorPlan(file, receipt, { confirmHash: receipt.planStateHash }),
        /SB-PRIVACY-003/,
    );
    // aplicar sem --receipt via CLI (RE-11): fixture nova, exit 0
    const f2 = buildFixture(t);
    const plan2 = planFor(f2.file);
    const planFile = join(f2.dir, 'plano2.json');
    writeFileSync(planFile, JSON.stringify(plan2));
    const cli = join(__dirname, '..', 'dist', 'privacy-executor.js');
    const run = spawnSync(process.execPath, [cli, 'apply', '--db', f2.file, '--guild', GA, '--user', U, '--plan', planFile, '--confirm', plan2.stateHash], { encoding: 'utf8', timeout: 30000 });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING/);
    void dir;
});

test('RE-13: receipt write failure after commit does NOT claim rollback — stdout carries the completed receipt', (t) => {
    const { dir, file } = buildFixture(t);
    const plan = planFor(file);
    const planFile = join(dir, 'plano.json');
    const receiptFile = join(dir, 'recibo-existente.json');
    writeFileSync(planFile, JSON.stringify(plan));
    writeFileSync(receiptFile, '{"preexistente":true}\n');
    const cli = join(__dirname, '..', 'dist', 'privacy-executor.js');
    const run = spawnSync(process.execPath, [cli, 'apply', '--db', file, '--guild', GA, '--user', U, '--plan', planFile, '--confirm', plan.stateHash, '--receipt', receiptFile], { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(run.status, 0, 'exit sinaliza a falha de gravação');
    assert.match(run.stdout, /COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING/, 'mas o commit é reportado como concluído, nunca como rollback');
    assert.equal(countsOf(file)['warns.target'], 0, 'transação efetivamente aplicada');
    assert.equal(readFileSync(receiptFile, 'utf8'), '{"preexistente":true}\n', 'recibo anterior jamais sobrescrito');
});

test('RE-14: pending outbox after restore blocks reapplication until reconciliation', async (t) => {
    const { dir, file } = buildFixture(t);
    const backupFile = join(dir, 'backup-pre.db');
    const src = new Database(file, { readOnly: true });
    await copyDatabase(src, backupFile);
    src.close();
    applyPlan(file, planFor(file));
    rmSync(file, { force: true });
    await restoreDatabase(backupFile, file);
    const outboxPath = join(dir, 'audit-outbox.jsonl');
    writeFileSync(outboxPath, JSON.stringify({ opId: 'op-pos-restore', guildId: GA, moderatorId: M, targetId: U, action: 'warn', reason: 'pendente', at: NOW }) + '\n', { mode: 0o600 });
    const plan = planFor(file, { outboxPath });
    assert.ok(plan.impediments.includes('outbox.matches'));
    assert.equal(applyPlan(file, plan, { outboxPath }).status, 'BLOCKED');
});

test('RE-16: GnuPG-encrypted backup restore reintroduces, then replan+reapply removes again', async (t) => {
    if (spawnSync('sh', ['-c', 'command -v gpg'], { encoding: 'utf8' }).status !== 0) {
        t.skip('gpg ausente neste ambiente');
        return;
    }
    const { dir, file } = buildFixture(t);
    const backupFile = join(dir, 'backup-pre.db');
    const src = new Database(file, { readOnly: true });
    await copyDatabase(src, backupFile);
    src.close();
    const passFile = join(dir, 'pass-re16.txt');
    writeFileSync(passFile, 'passphrase-sintetica-re16\n', { mode: 0o600 });
    const enc = join(dir, 'backup-pre.db.gpg');
    const encRun = spawnSync('gpg', ['--batch', '--yes', '--pinentry-mode', 'loopback', '--passphrase-file', passFile, '-c', '-o', enc, backupFile], { encoding: 'utf8', timeout: 60000 });
    assert.equal(encRun.status, 0, encRun.stderr);
    assert.equal(applyPlan(file, planFor(file)).status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    const decrypted = join(dir, 'decifrado.db');
    const decRun = spawnSync('gpg', ['--batch', '--yes', '--pinentry-mode', 'loopback', '--passphrase-file', passFile, '-d', '-o', decrypted, enc], { encoding: 'utf8', timeout: 60000 });
    assert.equal(decRun.status, 0, decRun.stderr);
    rmSync(file, { force: true });
    await restoreDatabase(decrypted, file);
    assert.equal(countsOf(file)['warns.target'], 2, 'restore do backup cifrado reintroduziu');
    assert.equal(applyPlan(file, planFor(file)).status, 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING');
    assert.equal(countsOf(file)['warns.target'], 0);
    rmSync(passFile, { force: true });
});
