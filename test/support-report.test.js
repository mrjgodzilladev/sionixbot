const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');

const DIST = join(__dirname, '..', 'dist');
const CANARY_TOKEN = 'Bot CANARYTOKENnaoPodeAparecer1234567890';
const CANARY_ID = '199999999999999991';
const CANARY_REASON = 'motivo-secreto-sintetico-xyz';

function makeRoot(t) {
    const root = mkdtempSync(join(tmpdir(), 'sionixbot-support-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    mkdirSync(join(root, 'dist'), { recursive: true });
    writeFileSync(join(root, 'dist', 'index.js'), '// marker\n');
    mkdirSync(join(root, 'node_modules', 'discord.js'), { recursive: true });
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'fixture', version: '3.0.0' }));
    const dados = join(root, 'dados');
    mkdirSync(dados, { recursive: true });
    writeFileSync(join(root, '.env'),
        `DISCORD_TOKEN=${CANARY_TOKEN}\nDISCORD_APPLICATION_ID=${CANARY_ID}\nGUILD_ID=${CANARY_ID}\nDATA_DIR=${dados}\nENABLE_STUDIO=1\n`);
    const db = createStore(join(dados, 'sionix.db'));
    db.addWarn('G1', 'U1', 'M1', CANARY_REASON);
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();
    rmSync(join(dados, 'sionix.db-wal'), { force: true });
    rmSync(join(dados, 'sionix.db-shm'), { force: true });
    return { root, dados };
}

function runSupport(root, args = [], extraEnv = {}) {
    const env = { ...process.env };
    for (const k of Object.keys(env)) {
        if (k.startsWith('STUDIO_') || ['DATA_DIR', 'DISCORD_TOKEN', 'DISCORD_APPLICATION_ID', 'GUILD_ID', 'ENABLE_STUDIO'].includes(k)) delete env[k];
    }
    Object.assign(env, extraEnv);
    return spawnSync(process.execPath, [join(DIST, 'support-report.js'), root, ...args], { env, encoding: 'utf8', timeout: 30000 });
}
const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

test('support report: human output contains no secrets, ids, reasons or absolute paths', (t) => {
    const { root, dados } = makeRoot(t);
    const dbFile = join(dados, 'sionix.db');
    const before = hash(dbFile);
    const res = runSupport(root);
    assert.equal(res.status, 0, res.stderr);
    for (const secret of [CANARY_TOKEN, CANARY_ID, CANARY_REASON, root]) {
        assert.ok(!res.stdout.includes(secret), `output must not contain: ${secret.slice(0, 24)}`);
    }
    assert.match(res.stdout, /Nenhum relatório foi enviado/);
    assert.match(res.stdout, /Revise as informações antes de compartilhá-las/);
    assert.equal(hash(dbFile), before, 'database untouched');
});

test('support report JSON: positive allowlist shape only', (t) => {
    const { root } = makeRoot(t);
    const res = runSupport(root, ['--json']);
    assert.equal(res.status, 0, res.stderr);
    const doc = JSON.parse(res.stdout);
    assert.deepEqual(Object.keys(doc).sort(), ['backups', 'credentials', 'doctor', 'generatedOn', 'limits', 'modules', 'runtime', 'storage', 'tool', 'version']);
    assert.equal(doc.credentials.tokenPresent, true);
    assert.equal(doc.credentials.valuesCollected, false);
    assert.equal(doc.modules.studio, true);
    assert.equal(doc.storage.databasePresent, true);
    assert.ok(!res.stdout.includes(CANARY_TOKEN));
    assert.ok(!res.stdout.includes(CANARY_ID));
});

test('support report --out: writes 0600 once, refuses overwrite and symlink destination', (t) => {
    const { root } = makeRoot(t);
    const out = join(root, 'relatorio.json');
    const first = runSupport(root, ['--out', out]);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(statSync(out).mode & 0o777, 0o600);
    const content = readFileSync(out, 'utf8');
    assert.ok(!content.includes(CANARY_TOKEN) && !content.includes(CANARY_ID) && !content.includes(CANARY_REASON));
    const second = runSupport(root, ['--out', out]);
    assert.notEqual(second.status, 0);
    assert.match(second.stderr + second.stdout, /SB-SUPPORT-001/);
    const linkTarget = join(root, 'alvo.json');
    writeFileSync(linkTarget, '{}');
    const link = join(root, 'link.json');
    symlinkSync(linkTarget, link);
    const viaLink = runSupport(root, ['--out', link]);
    assert.notEqual(viaLink.status, 0);
    assert.match(viaLink.stderr + viaLink.stdout, /link simbólico/);
    assert.equal(readFileSync(linkTarget, 'utf8'), '{}', 'symlink target untouched');
    assert.ok(lstatSync(link).isSymbolicLink());
});

test('support report on missing root still renders doctor failures without crashing or leaking', (t) => {
    const ghost = join(mkdtempSync(join(tmpdir(), 'sionixbot-support-ghost-')), 'nao-existe');
    const res = runSupport(ghost, ['--json']);
    const doc = JSON.parse(res.stdout);
    assert.equal(doc.credentials.tokenPresent, false);
    assert.equal(doc.storage.databasePresent, false);
    assert.ok(!res.stdout.includes(CANARY_TOKEN));
    void existsSync;
});

test('support report tolerates malformed package.json in target root (no stack, no crash)', (t) => {
    const { root } = makeRoot(t);
    writeFileSync(join(root, 'package.json'), '{isto nao e json');
    const res = runSupport(root, ['--json']);
    assert.equal(res.status, 0, res.stderr);
    const doc = JSON.parse(res.stdout);
    assert.equal(doc.version, null);
    assert.ok(!/at Object\.|at Module\./.test(res.stdout + res.stderr), 'no stack traces');
    assert.ok(!res.stdout.includes(CANARY_TOKEN));
});
