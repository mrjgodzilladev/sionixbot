const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, mkdirSync, rmSync, existsSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { spawnSync } = require('node:child_process');
const { resolveDataDir, assessDataDir, resolveOutboxPath } = require('../dist/core/data-dir');

const ROOT = '/raiz/do-projeto';

test('DATA_DIR resolution: unset keeps legacy default; empty refuses; relative anchors at project root', () => {
    assert.deepEqual(resolveDataDir({}, ROOT), { dir: join(ROOT, 'data'), explicit: false });
    assert.match(resolveDataDir({ DATA_DIR: '' }, ROOT).error, /vazio/);
    assert.match(resolveDataDir({ DATA_DIR: '   ' }, ROOT).error, /vazio/);
    assert.equal(resolveDataDir({ DATA_DIR: 'subdir x' }, ROOT).dir, resolve(ROOT, 'subdir x'));
    assert.equal(resolveDataDir({ DATA_DIR: 'dados-éeste' }, ROOT).dir, resolve(ROOT, 'dados-éeste'), 'unicode preserved');
    assert.equal(resolveDataDir({ DATA_DIR: '/absoluto/dados/' }, ROOT).dir, '/absoluto/dados');
});

test('empty-database guard: explicit DATA_DIR without DB + legacy DB present refuses (V4-R03)', () => {
    const stat = (present) => () => ({ exists: present, size: present ? 4096 : 0 });
    const base = { dir: '/dados', explicit: true, defaultDbPath: '/raiz/data/sionix.db' };
    // sem banco no alvo + legado presente -> recusa
    let calls = 0;
    const seq = (file) => ({ exists: file === base.defaultDbPath, size: file === base.defaultDbPath ? 4096 : 0 });
    void stat; void calls;
    assert.equal(assessDataDir({ ...base, allowEmpty: false, statDb: seq }).action, 'refuse');
    // instalação nova intencional liberada
    assert.equal(assessDataDir({ ...base, allowEmpty: true, statDb: seq }).action, 'open');
    // alvo com banco -> abre
    assert.equal(assessDataDir({ ...base, allowEmpty: false, statDb: () => ({ exists: true, size: 10 }) }).action, 'open');
    // nenhum legado em lugar nenhum -> primeiro boot legítimo
    assert.equal(assessDataDir({ ...base, allowEmpty: false, statDb: () => ({ exists: false, size: 0 }) }).action, 'open');
    // arquivo zero-byte no alvo conta como ausente -> recusa com legado
    const zero = (file) => file === base.defaultDbPath ? { exists: true, size: 4096 } : { exists: true, size: 0 };
    assert.equal(assessDataDir({ ...base, allowEmpty: false, statDb: zero }).action, 'refuse');
    // DATA_DIR explícito igual ao padrão -> abre (primeiro boot normal)
    assert.equal(assessDataDir({ dir: '/raiz/data', explicit: true, allowEmpty: false, defaultDbPath: '/raiz/data/sionix.db', statDb: () => ({ exists: false, size: 0 }) }).action, 'open');
    // sem DATA_DIR -> sempre abre (legado)
    assert.equal(assessDataDir({ dir: '/raiz/data', explicit: false, allowEmpty: false, defaultDbPath: '/raiz/data/sionix.db', statDb: seq }).action, 'open');
});

test('outbox path precedence: AUDIT_OUTBOX_PATH wins, then DATA_DIR, then legacy default', () => {
    assert.equal(resolveOutboxPath({ AUDIT_OUTBOX_PATH: '/tmp/meu-outbox.jsonl', DATA_DIR: '/dados' }, ROOT), '/tmp/meu-outbox.jsonl');
    assert.equal(resolveOutboxPath({ DATA_DIR: '/dados' }, ROOT), '/dados/audit-outbox.jsonl');
    assert.equal(resolveOutboxPath({}, ROOT), join(ROOT, 'data', 'audit-outbox.jsonl'));
});

function runDatabaseChild(extraEnv) {
    const env = { ...process.env };
    delete env.DATA_DIR; delete env.SIONIX_ALLOW_EMPTY_DATA_DIR; delete env.AUDIT_OUTBOX_PATH;
    Object.assign(env, extraEnv);
    const script = `
        const db = require(${JSON.stringify(join(__dirname, '..', 'dist/core/database'))});
        console.log('USER_VERSION=' + db.raw.prepare('PRAGMA user_version').get().user_version);
        db.raw.close();
    `;
    return spawnSync(process.execPath, ['-e', script], { env, encoding: 'utf8', timeout: 30000 });
}

test('integration: explicit DATA_DIR creates/opens its own database; empty explicit value refuses', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-datadir-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const dados = join(dir, 'dados');
    const first = runDatabaseChild({ DATA_DIR: dados, SIONIX_ALLOW_EMPTY_DATA_DIR: '1' });
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /USER_VERSION=7/);
    assert.ok(existsSync(join(dados, 'sionix.db')), 'db created inside DATA_DIR');
    const second = runDatabaseChild({ DATA_DIR: dados });
    assert.equal(second.status, 0, 'reopen without the allow flag once the DB exists there');
    // segundo diretório independente
    const outro = join(dir, 'outro');
    const third = runDatabaseChild({ DATA_DIR: outro, SIONIX_ALLOW_EMPTY_DATA_DIR: '1' });
    assert.equal(third.status, 0, third.stderr);
    assert.ok(existsSync(join(outro, 'sionix.db')));
    // vazio explícito recusa antes de abrir qualquer coisa
    const empty = runDatabaseChild({ DATA_DIR: '' });
    assert.notEqual(empty.status, 0);
    assert.match(empty.stderr + empty.stdout, /DATA_DIR está definido mas vazio/);
});

test('integration: DATA_DIR without database refuses when legacy database exists (guard, V4-R03)', (t) => {
    const repoDb = join(__dirname, '..', 'data', 'sionix.db');
    // Fixture autossuficiente (M6/V4): em checkout limpo (CI) criamos um banco
    // legado dummy >0 bytes no caminho padrão e removemos só o que criamos.
    let createdLegacy = false; let createdDataDir = false;
    if (!existsSync(repoDb)) {
        const dataDirPath = join(__dirname, '..', 'data');
        createdDataDir = !existsSync(dataDirPath);
        try {
            mkdirSync(dataDirPath, { recursive: true });
            writeFileSync(repoDb, Buffer.alloc(4096, 3));
        } catch (error) {
            // GOV-017AC/V4-017A-03: em container rootless com uid mapeado ≠
            // dono do volume do checkout, a fixture legada em data/ (0700 do
            // dono real) é inacessível — limitação do harness/ambiente, não
            // do produto (o mesmo teste passa no host e como root-mapeado).
            if (error.code === 'EACCES' || error.code === 'EPERM') {
                t.skip('fixture legada inacessível por mapeamento de usuário do container (ambiente, não produto)');
                return;
            }
            throw error;
        }
        createdLegacy = true;
        t.after(() => {
            rmSync(repoDb, { force: true });
            if (createdDataDir) rmSync(dataDirPath, { recursive: true, force: true });
        });
    }
    void createdLegacy;
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-datadir-guard-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const vazio = join(dir, 'volume-nao-montado');
    const res = runDatabaseChild({ DATA_DIR: vazio });
    assert.notEqual(res.status, 0);
    assert.match(res.stderr + res.stdout, /SIONIX_ALLOW_EMPTY_DATA_DIR=1/);
    assert.ok(!existsSync(join(vazio, 'sionix.db')), 'nenhum banco vazio criado silenciosamente');
    // e o legado continua íntegro (guarda só leu existência)
    assert.ok(existsSync(repoDb));
    void writeFileSync;
});
