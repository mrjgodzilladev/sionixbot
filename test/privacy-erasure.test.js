// GOV-014 Etapa N: exclusão individual SOMENTE sobre fixtures sintéticas.
// O motor de aplicação (scripts/privacy-erasure-apply.js) não é distribuído
// no pacote de produção e nenhum entrypoint de src/ o alcança.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { buildErasurePlan, collectCategoryCounts } = require('../dist/core/privacy-plan');
const { applyErasurePlan } = require('../scripts/privacy-erasure-apply');
const { acquireInstanceLock } = require('../dist/core/instance-lock');

const GA = '100000000000000101';
const GB = '100000000000000102';
const U = '100000000000000201';
const V = '100000000000000202';
const M = '100000000000000203';

function buildFixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-erasure-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'sionix.db');
    const db = createStore(file);
    const raw = db.raw;
    const ins = (sql, ...v) => raw.prepare(sql).run(...v);
    const now = 1700000000000;
    // GA — alvo U
    ins(`INSERT INTO warns VALUES (1,?,'100000000000000201',?,'spam',?)`, GA, M, now);
    ins(`INSERT INTO warns VALUES (2,?,'100000000000000201',?,'spam2',?)`, GA, M, now + 1);
    ins(`INSERT INTO warns VALUES (3,?,'100000000000000202',?,'moderado pelo U',?)`, GA, U, now + 2);
    ins(`INSERT INTO stats_mod VALUES (1,?,?,?,'ban','x',?,NULL)`, GA, M, U, now);
    ins(`INSERT INTO stats_mod VALUES (2,?,?,?,'warn','x',?,NULL)`, GA, M, U, now + 1);
    ins(`INSERT INTO stats_mod VALUES (3,?,?,?,'kick','x',?,NULL)`, GA, U, V, now + 2);
    ins(`INSERT INTO tickets VALUES (1,?,'C1',?,'Suporte','aberto',?,NULL,NULL,NULL)`, GA, U, now);
    ins(`INSERT INTO tickets VALUES (2,?,'C2',?,'Suporte','fechado',?,?,?,'ok')`, GA, U, now, now + 5, M);
    ins(`INSERT INTO tickets VALUES (3,?,'C3',?,'Suporte','fechado',?,?,?,'ok')`, GA, V, now, now + 6, U);
    ins(`INSERT INTO tempbans VALUES (1,?,?,?,'temp',?)`, GA, U, M, now + 99999);
    ins(`INSERT INTO afk VALUES (?,?, 'ausente',?)`, GA, U, now);
    ins(`INSERT INTO suggestions VALUES (1,?,'C1','S1',?,'sugestao do U',0,1,0,?)`, GA, U, now);
    ins(`INSERT INTO suggestions VALUES (2,?,'C1','S2',?,'sugestao do V',0,0,0,?)`, GA, V, now);
    ins(`INSERT INTO suggestion_votes VALUES (1,?,'up')`, V);
    ins(`INSERT INTO suggestion_votes VALUES (1,?,'up')`, U);
    ins(`INSERT INTO suggestion_votes VALUES (2,?,'up')`, U);
    ins(`INSERT INTO polls VALUES (1,?,'C1','P1','pergunta U','["a"]',?)`, GA, now);
    ins(`INSERT INTO polls VALUES (2,?,'C1','P2','pergunta V','["a"]',?)`, GA, now);
    ins(`INSERT INTO poll_votes VALUES (1,?,0)`, V);
    ins(`INSERT INTO poll_votes VALUES (1,?,0)`, U);
    ins(`INSERT INTO poll_votes VALUES (2,?,0)`, U);
    ins(`INSERT INTO giveaways VALUES (1,?,'C1','G1','premio U',1,?,0,?,NULL)`, GA, now + 9999, U);
    ins(`INSERT INTO giveaways VALUES (2,?,'C1','G2','premio V',1,?,0,?,NULL)`, GA, now + 9999, V);
    ins(`INSERT INTO giveaway_entries VALUES (1,?)`, V);
    ins(`INSERT INTO giveaway_entries VALUES (1,?)`, U);
    ins(`INSERT INTO giveaway_entries VALUES (2,?)`, U);
    ins(`INSERT INTO jobs VALUES ('job-rem-pend',?,'reminder',?,'pending',100,0,NULL,NULL)`, GA, JSON.stringify({ userId: U, message: 'oi' }));
    ins(`INSERT INTO jobs VALUES ('job-temp-pend',?,'tempban',?,'pending',100,0,NULL,NULL)`, GA, JSON.stringify({ userId: U, banReason: 'x' }));
    ins(`INSERT INTO jobs VALUES ('job-rem-done',?,'reminder',?,'done',100,1,50,'confirmed')`, GA, JSON.stringify({ userId: U, message: 'oi' }));
    // GB — mesmo usuário, outra comunidade (não pode ser tocado)
    ins(`INSERT INTO warns VALUES (10,?,'100000000000000201',?,'outra guild',?)`, GB, M, now);
    ins(`INSERT INTO afk VALUES (?,?,'gb',?)`, GB, U, now);
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();
    // Registro do harness: identidade (realpath) + hash no nascimento da fixture (RES-014C-01).
    const { realpathSync, writeFileSync: wf } = require('node:fs');
    const registryPath = join(dir, 'fixture-registry.json');
    const sha = createHash('sha256').update(readFileSync(file)).digest('hex');
    wf(registryPath, JSON.stringify({ files: [{ path: realpathSync(file), sha256: sha }] }));
    return { dir, file, registryPath };
}

const planFor = (file) => buildErasurePlan(file, { guildId: GA, userId: U });
const countsOf = (file) => {
    // leitura auxiliar do harness (não é caminho de produto)
    const { Database } = require('../dist/core/sqlite-adapter');
    const db = new Database(file, { readOnly: true });
    try { return collectCategoryCounts(db, GA, U); } finally { db.close(); }
};
const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

test('plan inventories scoped categories honestly and dry-run mutates nothing', (t) => {
    const { file, registryPath } = buildFixture(t);
    const before = hash(file);
    const plan = planFor(file);
    assert.equal(hash(file), before, 'planning is read-only on the main file');
    const byId = Object.fromEntries(plan.categories.map(c => [c.id, c]));
    assert.equal(byId['warns.target'].count, 2);
    assert.equal(byId['warns.moderator'].count, 1);
    assert.equal(byId['stats.target'].action, 'anonymize');
    assert.equal(byId['tickets.owner'].count, 2);
    assert.equal(byId['suggestions.receivedVotes'].count, 2);
    assert.equal(byId['jobs.pendingUser'].count, 2);
    assert.ok(plan.impediments.includes('jobs.pendingUser'));
    assert.ok(plan.impediments.includes('tempbans.user'));
    assert.equal(byId['discord.external'].action, 'external');
    assert.match(plan.fingerprint, /^[0-9a-f]{64}$/);
});

test('apply on synthetic fixture: scoped deletion/anonymization, other guild and third parties preserved', (t) => {
    const { file, registryPath } = buildFixture(t);
    const plan = planFor(file);
    const result = applyErasurePlan(file, plan, { registryPath });
    assert.equal(result.alreadyApplied, false);
    assert.ok(result.deleted > 0 && result.anonymized > 0);
    const after = countsOf(file);
    for (const id of ['warns.target', 'tickets.owner', 'afk.user', 'suggestions.author', 'suggestionVotes.user', 'pollVotes.user', 'giveawayEntries.user', 'suggestions.receivedVotes']) {
        assert.equal(after[id], 0, `${id} should be zero after apply`);
    }
    for (const id of ['warns.moderator', 'stats.target', 'stats.moderator', 'tickets.closedBy']) {
        assert.equal(after[id], 0, `${id} anonymized`);
    }
    // retidos de revisão continuam lá:
    assert.equal(after['tempbans.user'], 1);
    // enquetes em si não são do usuário (schema nem tem host): permanecem
    assert.equal(after['pollVotes.user'], 0);
    assert.equal(after['giveaways.host'], 1);
    assert.equal(after['jobs.pendingUser'], 2);
    assert.equal(after['jobs.terminalUser'], 1);
    // GB intacta:
    const { Database } = require('../dist/core/sqlite-adapter');
    const db = new Database(file, { readOnly: true });
    try {
        assert.equal(db.prepare("SELECT count(*) c FROM warns WHERE guild_id=? AND user_id=?").get(GB, U).c, 1, 'other guild untouched');
        assert.equal(db.prepare("SELECT count(*) c FROM afk WHERE guild_id=? AND user_id=?").get(GB, U).c, 1);
        // V continua íntegro em GA (só o moderador foi anonimizado no warn dele):
        assert.equal(db.prepare("SELECT count(*) c FROM warns WHERE guild_id=? AND user_id=?").get(GA, V).c, 1);
        assert.equal(db.prepare("SELECT count(*) c FROM warns WHERE guild_id=? AND user_id=? AND moderator_id='anonimizado'").get(GA, V).c, 1);
        assert.equal(db.prepare('PRAGMA quick_check(1)').get().quick_check, 'ok');
    } finally { db.close(); }
    // repetição segura:
    const again = applyErasurePlan(file, plan, { registryPath });
    assert.equal(again.alreadyApplied, true);
});

test('stale or tampered plan is refused without changes', (t) => {
    const { file, registryPath } = buildFixture(t);
    const plan = planFor(file);
    const tampered = { ...plan, fingerprint: '0'.repeat(64) };
    assert.throws(() => applyErasurePlan(file, tampered, { registryPath }), /desatualizado|PLAN_STALE|Replaneje/);
    const db = createStore(file);
    db.addWarn(GA, U, M, 'novo apos o plano');
    db.raw.close();
    assert.throws(() => applyErasurePlan(file, plan, { registryPath }), /Recusado|desatualizado|Replaneje/);
    assert.equal(countsOf(file)['warns.target'], 3, 'new row preserved; nothing applied');
});

test('mid-transaction failure rolls back everything', (t) => {
    const { file, registryPath } = buildFixture(t);
    const plan = planFor(file);
    const before = countsOf(file);
    assert.throws(() => applyErasurePlan(file, plan, { failAfter: 2, registryPath }), /falha injetada/);
    assert.deepEqual(countsOf(file), before);
});

test('apply refuses while the instance lock is held, and refuses the real default database path', (t) => {
    const { file, dir, registryPath } = buildFixture(t);
    const plan = planFor(file);
    const handle = acquireInstanceLock(dir);
    try {
        assert.throws(() => applyErasurePlan(file, plan, { registryPath }), /SB-LOCK-001/);
    } finally { handle.release(); }
    const repoDb = join(__dirname, '..', 'data', 'sionix.db');
    assert.throws(() => applyErasurePlan(repoDb, plan), /Recusado/);
    void cpSync; void existsSync;
});

test('invalid scope and nonexistent user: format refused; empty plan applies as no-op', (t) => {
    const { file, registryPath } = buildFixture(t);
    assert.throws(() => buildErasurePlan(file, { guildId: 'abc', userId: U }), /SB-PRIVACY-002/);
    assert.throws(() => buildErasurePlan(file, { guildId: GA, userId: 'x' }), /SB-PRIVACY-002/);
    const empty = buildErasurePlan(file, { guildId: GA, userId: '100000000000000299' });
    assert.ok(empty.categories.every(c => c.count === null || c.count === 0));
    const res = applyErasurePlan(file, empty, { registryPath });
    assert.equal(res.deleted, 0);
});

test('restore of a pre-erasure backup reintroduces rows (documented limitation, not hidden)', (t) => {
    const { file, dir, registryPath } = buildFixture(t);
    const backupCopy = join(dir, 'pre-erasure.db');
    cpSync(file, backupCopy);
    applyErasurePlan(file, planFor(file), { registryPath });
    assert.equal(countsOf(file)['warns.target'], 0);
    cpSync(backupCopy, file); // operador restaurando backup antigo (simulação)
    rmSync(file + '-wal', { force: true }); rmSync(file + '-shm', { force: true }); // restore limpo não traz WAL
    assert.equal(countsOf(file)['warns.target'], 2, 'restore reintroduces — operators must re-plan/re-apply after restores');
});

test('production CLI exposes planning only: apply attempts are refused (SB-PRIVACY-001)', (t) => {
    const { file, registryPath } = buildFixture(t);
    const cli = join(__dirname, '..', 'dist', 'privacy-plan.js');
    const before = hash(file);
    const attempt = spawnSync(process.execPath, [cli, 'apply', '--db', file, '--guild', GA, '--user', U], { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(attempt.status, 0);
    assert.match(attempt.stderr + attempt.stdout, /SB-PRIVACY-001/);
    const dry = spawnSync(process.execPath, [cli, '--db', file, '--guild', GA, '--user', U], { encoding: 'utf8', timeout: 30000 });
    assert.equal(dry.status, 0, dry.stderr);
    const plan = JSON.parse(dry.stdout);
    assert.equal(plan.scope.userId, U);
    assert.equal(hash(file), before, 'CLI dry-run did not mutate the database file');
});

test('planner handles pre-v2 legacy schema (no jobs table) and malformed job payloads', (t) => {
    const { Database } = require('../dist/core/sqlite-adapter');
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-erasure-legacy-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'legacy.db');
    const db = new Database(file);
    db.exec(`
        CREATE TABLE warns (id INTEGER PRIMARY KEY, guild_id TEXT, user_id TEXT, moderator_id TEXT, reason TEXT, created_at INTEGER);
        CREATE TABLE stats_mod (id INTEGER PRIMARY KEY, guild_id TEXT, moderator_id TEXT, alvo_id TEXT, acao TEXT, motivo TEXT, created_at INTEGER);
        CREATE TABLE tickets (id INTEGER PRIMARY KEY, guild_id TEXT, channel_id TEXT, user_id TEXT, category TEXT, status TEXT, created_at INTEGER, closed_at INTEGER, closed_by TEXT, close_reason TEXT);
        CREATE TABLE tempbans (id INTEGER PRIMARY KEY, guild_id TEXT, user_id TEXT, moderator_id TEXT, reason TEXT, unban_at INTEGER);
        CREATE TABLE afk (guild_id TEXT, user_id TEXT, reason TEXT, since INTEGER);
        CREATE TABLE suggestions (id INTEGER PRIMARY KEY, guild_id TEXT, channel_id TEXT, message_id TEXT, author_id TEXT, content TEXT, anonymous INTEGER, upvotes INTEGER, downvotes INTEGER, created_at INTEGER);
        CREATE TABLE suggestion_votes (suggestion_id INTEGER, user_id TEXT, vote TEXT);
        CREATE TABLE polls (id INTEGER PRIMARY KEY, guild_id TEXT, channel_id TEXT, message_id TEXT, question TEXT, options TEXT, created_at INTEGER);
        CREATE TABLE poll_votes (poll_id INTEGER, user_id TEXT, option_index INTEGER);
        CREATE TABLE giveaways (id INTEGER PRIMARY KEY, guild_id TEXT, channel_id TEXT, message_id TEXT, prize TEXT, winners INTEGER, ends_at INTEGER, ended INTEGER, host_id TEXT);
        CREATE TABLE giveaway_entries (giveaway_id INTEGER, user_id TEXT);
        INSERT INTO warns VALUES (1,'${GA}','${U}','${M}','legado',1)`);
    db.close();
    const plan = buildErasurePlan(file, { guildId: GA, userId: U });
    const byId = Object.fromEntries(plan.categories.map(c => [c.id, c]));
    assert.equal(byId['warns.target'].count, 1);
    assert.equal(byId['jobs.pendingUser'].count, 0, 'pre-v2 sem tabela jobs = 0, sem crash');
    // payload malformado em banco v7: json_valid filtra sem explodir
    const db2 = createStore(file);
    db2.enqueueJob('job-bom', GA, 'reminder', { userId: U, message: 'ok' }, 100);
    // payload JSON válido mas não-objeto (o CHECK json_valid impede malformado):
    db2.raw.prepare("INSERT INTO jobs VALUES ('job-mal','100000000000000101','reminder','123','pending',100,0,NULL,NULL)").run();
    db2.raw.close();
    const plan2 = buildErasurePlan(file, { guildId: GA, userId: U });
    const byId2 = Object.fromEntries(plan2.categories.map(c => [c.id, c]));
    assert.equal(byId2['jobs.pendingUser'].count, 1, 'payload não-objeto ignorado sem crash, válido contado');
});

test('planner refuses while instance lock is held; engine refuses legacy pre-v2 fixture', (t) => {
    const { file, dir, registryPath } = buildFixture(t);
    const handle = acquireInstanceLock(dir);
    try {
        assert.throws(() => buildErasurePlan(file, { guildId: GA, userId: U }), /SB-LOCK-001/);
    } finally { handle.release(); }
    // legado pré-v2: motor recusa (planejar é ok; aplicar não)
    const { Database } = require('../dist/core/sqlite-adapter');
    const legacyFile = join(dir, 'legacy-aplicar.db');
    const legacy = new Database(legacyFile);
    legacy.exec(`CREATE TABLE warns (id INTEGER PRIMARY KEY, guild_id TEXT, user_id TEXT, moderator_id TEXT, reason TEXT, created_at INTEGER);
        INSERT INTO warns VALUES (1,'${GA}','${U}','${M}','legado',1)`);
    legacy.close();
    const fakePlan = { tool: 'sionixbot-privacy-plan', scope: { guildId: GA, userId: U }, fingerprint: 'x'.repeat(64) };
    const legacyRegistry = join(dir, 'legacy-registry.json');
    writeFileSync(legacyRegistry, JSON.stringify({ files: [{ path: legacyFile, sha256: createHash('sha256').update(readFileSync(legacyFile)).digest('hex') }] }));
    assert.throws(() => applyErasurePlan(legacyFile, fakePlan, { registryPath: legacyRegistry }), /pré-v2|legado/);
});

test('engine refuses symlink alias to the protected default database path', (t) => {
    const { dir } = buildFixture(t);
    const { symlinkSync } = require('node:fs');
    const alias = join(dir, 'atalho.db');
    symlinkSync(join(__dirname, '..', 'data', 'sionix.db'), alias);
    const fakePlan = { tool: 'sionixbot-privacy-plan', scope: { guildId: GA, userId: U }, fingerprint: 'y'.repeat(64) };
    assert.throws(() => applyErasurePlan(alias, fakePlan), /Recusado/);
});
