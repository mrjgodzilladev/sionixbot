// GOV-014C Etapa D: backup/restore nunca sobrescrevem origem nem arquivos protegidos.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createHash } = require('node:crypto');
const { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { copyDatabase, restoreDatabase } = require('../dist/core/sqlite-backup');
const { Database } = require('../dist/core/sqlite-adapter');
const { lockDbPath } = require('../dist/core/instance-lock');

const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-backup-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'sionix.db');
    const db = createStore(file);
    db.addWarn('G', 'U', 'M', 'origem');
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();
    return { dir, file };
}

test('backup refuses destination == source (direct, symlink alias and hardlink), source untouched', async (t) => {
    const { dir, file } = fixture(t);
    const before = hash(file);
    const ro = new Database(file, { readOnly: true });
    try {
        await assert.rejects(copyDatabase(ro, file), /já existe|EEXIST|file already exists/i);
        const alias = join(dir, 'alias.db');
        symlinkSync(file, alias);
        await assert.rejects(copyDatabase(ro, alias), /link simbólico|já existe|EEXIST/i);
        const hard = join(dir, 'hard.db');
        linkSync(file, hard);
        await assert.rejects(copyDatabase(ro, hard), /já existe|EEXIST/i);
        await assert.rejects(copyDatabase(ro, lockDbPath(dir)), /exclusividade|lock/i);
        assert.ok(!existsSync(lockDbPath(dir)), 'reserved lock path was not created by backup');
    } finally { ro.close(); }
    assert.equal(hash(file), before);
});

test('backup refuses dangling symlink destination without creating the target', async (t) => {
    const { dir, file } = fixture(t);
    const target = join(dir, 'nao-deve-existir.db');
    const link = join(dir, 'destino-link.db');
    symlinkSync(target, link);
    const ro = new Database(file, { readOnly: true });
    try {
        await assert.rejects(copyDatabase(ro, link), /link simbólico/);
    } finally { ro.close(); }
    assert.ok(!existsSync(target), 'symlink target was not created');
});

test('backup to a protected existing file (outbox-shaped fixture) is refused; valid backup still works', async (t) => {
    const { dir, file } = fixture(t);
    const outbox = join(dir, 'audit-outbox.jsonl');
    writeFileSync(outbox, '{"op":"x"}\n', { mode: 0o600 });
    const ro = new Database(file, { readOnly: true });
    let backupPath;
    try {
        await assert.rejects(copyDatabase(ro, outbox), /já existe|EEXIST/i);
        assert.equal(readFileSync(outbox, 'utf8'), '{"op":"x"}\n');
        backupPath = join(dir, 'ok.db');
        await copyDatabase(ro, backupPath);
    } finally { ro.close(); }
    assert.ok(existsSync(backupPath));
    const restored = join(dir, 'restored.db');
    await restoreDatabase(backupPath, restored);
    const db = new Database(restored, { readOnly: true });
    assert.equal(db.prepare('SELECT count(*) c FROM warns').get().c, 1);
    db.close();
});
