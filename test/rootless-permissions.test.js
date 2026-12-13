// GOV-017AC V4-017A-03: permissões em instalações não-root / volumes com
// ownership incompatível. Ensaios direcionados §11.3 (itens 3–8): diretório
// inacessível, banco inacessível, outbox inacessível, backup sem permissão,
// retention sem permissão — executor sem permissão já coberto em PE-27.
// Nenhum chmod afrouxa controles: falhas devem ser recusas claras.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { chmodSync, existsSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { Database } = require('../dist/core/sqlite-adapter');
const { copyDatabase } = require('../dist/core/sqlite-backup');
const { buildRetentionPlan } = require('../dist/core/retention-plan');

const CHILD = join(__dirname, '..', 'scripts', 'gov014-runtime-child.js');

function skipIfRoot(t) {
    if (process.platform === 'win32') { t.skip('permissões POSIX'); return true; }
    if (typeof process.geteuid === 'function' && process.geteuid() === 0) { t.skip('root ignora bits de permissão'); return true; }
    return false;
}

function fixtureDir(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-perm-'));
    t.after(() => {
        try { chmodSync(dir, 0o700); } catch { /* ok */ }
        rmSync(dir, { recursive: true, force: true });
    });
    return dir;
}

function childEnv(dataDir, extra = {}) {
    return {
        ...process.env,
        SIONIX_ALLOW_EMPTY_DATA_DIR: '1',
        DATA_DIR: dataDir,
        DISCORD_TOKEN: 'Bot fake-nao-conecta',
        ...extra,
    };
}

function boot(dataDir, extra = {}) {
    return spawnSync(process.execPath, [CHILD, 'boot'], { env: childEnv(dataDir, extra), encoding: 'utf8', timeout: 30000 });
}

test('inaccessible DATA_DIR (0500): boot refuses with SB-LOCK-002, nothing created', (t) => {
    if (skipIfRoot(t)) return;
    const dir = fixtureDir(t);
    const dados = join(dir, 'dados');
    const db = createStore(join(dir, 'seed.db')); // garante runtime aquecido; dados real abaixo
    db.raw.close();
    const { mkdirSync } = require('node:fs');
    mkdirSync(dados, { recursive: true });
    const seed = createStore(join(dados, 'sionix.db'));
    seed.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    seed.raw.close();
    chmodSync(dados, 0o500);
    try {
        const res = boot(dados);
        assert.notEqual(res.status, 0);
        assert.match(res.stderr + res.stdout, /SB-LOCK-002/);
    } finally { chmodSync(dados, 0o700); }
});

test('inaccessible database file (0400): boot refuses to open, no silent overwrite', (t) => {
    if (skipIfRoot(t)) return;
    const dir = fixtureDir(t);
    const dados = join(dir, 'dados');
    const { mkdirSync } = require('node:fs');
    mkdirSync(dados, { recursive: true });
    const seed = createStore(join(dados, 'sionix.db'));
    seed.addWarn('G', 'U', 'M', 'sintetico');
    seed.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    seed.raw.close();
    chmodSync(join(dados, 'sionix.db'), 0o400);
    try {
        const res = boot(dados);
        assert.notEqual(res.status, 0);
        assert.match(res.stderr + res.stdout, /Não foi possível abrir/);
        assert.equal(statSizeSafe(join(dados, 'sionix.db')) > 0, true);
    } finally { chmodSync(join(dados, 'sionix.db'), 0o600); }
});

function statSizeSafe(f) {
    try { return require('node:fs').statSync(f).size; } catch { return 0; }
}

test('inaccessible external outbox directory (0500): boot refuses with SB-LOCK-002', (t) => {
    if (skipIfRoot(t)) return;
    const dir = fixtureDir(t);
    const dados = join(dir, 'dados');
    const outDir = join(dir, 'outbox-ro');
    const { mkdirSync } = require('node:fs');
    mkdirSync(outDir, { recursive: true });
    chmodSync(outDir, 0o500);
    try {
        const res = boot(dados, { AUDIT_OUTBOX_PATH: join(outDir, 'audit-outbox.jsonl') });
        assert.notEqual(res.status, 0);
        assert.match(res.stderr + res.stdout, /SB-LOCK-002/);
    } finally { chmodSync(outDir, 0o700); }
});

test('backup to unwritable destination is rejected without partial file', async (t) => {
    if (skipIfRoot(t)) return;
    const dir = fixtureDir(t);
    const src = createStore(join(dir, 'src.db'));
    src.addWarn('G', 'U', 'M', 'sintetico');
    src.raw.close();
    const roDir = join(dir, 'ro');
    const { mkdirSync } = require('node:fs');
    mkdirSync(roDir, { recursive: true });
    chmodSync(roDir, 0o500);
    try {
        const handle = new Database(join(dir, 'src.db'), { readOnly: true });
        try {
            await assert.rejects(copyDatabase(handle, join(roDir, 'backup.db')));
        } finally { handle.close(); }
        assert.ok(!existsSync(join(roDir, 'backup.db')), 'nenhum arquivo parcial');
    } finally { chmodSync(roDir, 0o700); }
});

test('retention planner on inaccessible directory refuses (SB-RET-002) without mutation', (t) => {
    if (skipIfRoot(t)) return;
    const dir = fixtureDir(t);
    const dados = join(dir, 'dados');
    const { mkdirSync } = require('node:fs');
    mkdirSync(dados, { recursive: true });
    const seed = createStore(join(dados, 'sionix.db'));
    seed.raw.close();
    chmodSync(dados, 0o000);
    try {
        assert.throws(() => buildRetentionPlan(join(dados, 'sionix.db'), { now: Date.UTC(2026, 11, 13) }), /SB-RET-002/);
    } finally { chmodSync(dados, 0o700); }
});
