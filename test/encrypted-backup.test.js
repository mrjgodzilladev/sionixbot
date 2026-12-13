// GOV-017A Onda 2: backup criptografado — validação EXCLUSIVAMENTE sintética.
// Procedimento ensaiado aqui com GnuPG simétrico (age não está instalado
// neste host: o caminho age segue documentado e NÃO executado — NOT_RUN).
// A passphrase é sintética de teste, em arquivo 0600 temporário removido ao
// fim; nenhuma chave produtiva é gerada. Falhas nunca sobrescrevem origem
// nem backups válidos anteriores (destino protegido por guarda wx).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { Database } = require('../dist/core/sqlite-adapter');
const { copyDatabase } = require('../dist/core/sqlite-backup');

const GA = '100000000000000101';
const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
const hasTool = (bin) => spawnSync('sh', ['-c', `command -v ${bin}`], { encoding: 'utf8' }).status === 0;

async function makeBackup(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-encbackup-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'sionix.db');
    const db = createStore(file);
    db.raw.prepare('INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES (?,?,?,?,?)')
        .run(GA, '100000000000000201', '100000000000000203', 'sintetico', 1700000000000);
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();
    const backup = join(dir, 'backup.db');
    const src = new Database(file, { readOnly: true });
    await copyDatabase(src, backup);
    src.close();
    return { dir, file, backup };
}

function gpg(args, opts = {}) {
    return spawnSync('gpg', ['--batch', '--yes', '--pinentry-mode', 'loopback', ...args], { encoding: 'utf8', timeout: 60000, ...opts });
}

// Guarda de destino do procedimento documentado: recusa sobrescrever.
function encryptGuarded(passFile, input, output) {
    if (existsSync(output)) return { status: 99, stderr: 'destino existe (recusa wx do procedimento)' };
    return gpg(['--passphrase-file', passFile, '-c', '-o', output, input]);
}

test('encrypted backup round-trip (GnuPG symmetric, synthetic): backup -> encrypt -> decrypt -> verified restore', async (t) => {
    if (!hasTool('gpg')) { t.skip('gpg ausente neste ambiente'); return; }
    const { dir, backup } = await makeBackup(t);
    const passFile = join(dir, 'passphrase-teste.txt');
    writeFileSync(passFile, 'passphrase-sintetica-de-teste-017a\n', { mode: 0o600 });
    const encrypted = join(dir, 'backup.db.gpg');
    const sourceBefore = hash(backup);
    const enc = encryptGuarded(passFile, backup, encrypted);
    assert.equal(enc.status, 0, enc.stderr);
    assert.ok(existsSync(encrypted));
    assert.notEqual(hash(encrypted), sourceBefore, 'artefato cifrado difere do claro');
    // ciphertext não contém marcador em claro do conteúdo sintético
    assert.ok(!readFileSync(encrypted).includes(Buffer.from('sintetico')));

    const restored = join(dir, 'restaurado.db');
    const dec = gpg(['--passphrase-file', passFile, '-d', '-o', restored, encrypted]);
    assert.equal(dec.status, 0, dec.stderr);
    const db = new Database(restored, { readOnly: true });
    try {
        assert.equal(db.prepare('PRAGMA quick_check(1)').get().quick_check, 'ok');
        assert.equal(db.prepare('SELECT count(*) c FROM warns').get().c, 1);
    } finally { db.close(); }
    assert.equal(hash(backup), sourceBefore, 'origem intacta em todo o fluxo');
    rmSync(passFile, { force: true });
    assert.ok(!existsSync(passFile), 'passphrase de teste removida');
});

test('wrong passphrase, tampered ciphertext and truncation all fail decryption', async (t) => {
    if (!hasTool('gpg')) { t.skip('gpg ausente neste ambiente'); return; }
    const { dir, backup } = await makeBackup(t);
    const passFile = join(dir, 'pass.txt');
    const wrongFile = join(dir, 'pass-errada.txt');
    const encrypted = join(dir, 'backup.db.gpg');
    writeFileSync(passFile, 'correta-sintetica\n', { mode: 0o600 });
    writeFileSync(wrongFile, 'errada-sintetica\n', { mode: 0o600 });
    assert.equal(encryptGuarded(passFile, backup, encrypted).status, 0);

    const outWrong = join(dir, 'wrong.db');
    const wrong = gpg(['--passphrase-file', wrongFile, '-d', '-o', outWrong, encrypted]);
    assert.notEqual(wrong.status, 0, 'chave incorreta deve falhar');

    const tampered = join(dir, 'adulterado.gpg');
    const bytes = readFileSync(encrypted);
    bytes[bytes.length - 10] ^= 0xff;
    writeFileSync(tampered, bytes);
    const outTampered = join(dir, 'tampered.db');
    const tamper = gpg(['--passphrase-file', passFile, '-d', '-o', outTampered, tampered]);
    assert.notEqual(tamper.status, 0, 'adulteração deve falhar (autenticação do formato simétrico)');

    const truncated = join(dir, 'truncado.gpg');
    writeFileSync(truncated, readFileSync(encrypted).subarray(0, Math.floor(bytes.length / 2)));
    const outTrunc = join(dir, 'trunc.db');
    const trunc = gpg(['--passphrase-file', passFile, '-d', '-o', outTrunc, truncated]);
    assert.notEqual(trunc.status, 0, 'truncado deve falhar');
    rmSync(passFile, { force: true });
    rmSync(wrongFile, { force: true });
});

test('existing destination and unwritable destination are refused; valid backups are never overwritten', async (t) => {
    if (!hasTool('gpg')) { t.skip('gpg ausente neste ambiente'); return; }
    const { dir, backup } = await makeBackup(t);
    const passFile = join(dir, 'pass.txt');
    writeFileSync(passFile, 'sintetica-017a\n', { mode: 0o600 });
    const encrypted = join(dir, 'backup.db.gpg');
    assert.equal(encryptGuarded(passFile, backup, encrypted).status, 0);
    const goodHash = hash(encrypted);
    const again = encryptGuarded(passFile, backup, encrypted);
    assert.notEqual(again.status, 0, 'guarda wx recusa o segundo destino');
    assert.equal(hash(encrypted), goodHash, 'cópia válida anterior intacta');
    const full = gpg(['--passphrase-file', passFile, '-c', '-o', '/dev/full', backup]);
    assert.notEqual(full.status, 0, 'falha de escrita (ENOSPC simulado) deve falhar');
    assert.equal(hash(backup), hash(backup), 'origem legível');
    rmSync(passFile, { force: true });
});

test('age path is documented but NOT RUN unless the tool is installed (honest skip)', async (t) => {
    if (!hasTool('age')) { t.skip('age ausente neste host: procedimento documentado, ensaio NOT_RUN'); return; }
    const { dir, backup } = await makeBackup(t);
    const { spawnSync: sp } = require('node:child_process');
    const keyFile = join(dir, 'chave-idade-teste.txt');
    const gen = sp('age-keygen', ['-o', keyFile], { encoding: 'utf8', timeout: 60000 });
    assert.equal(gen.status, 0, gen.stderr);
    const pub = readFileSync(keyFile, 'utf8').match(/^# public key: (.+)$/m)[1];
    const encrypted = join(dir, 'backup.db.age');
    assert.equal(sp('age', ['-r', pub, '-o', encrypted, backup], { encoding: 'utf8', timeout: 60000 }).status, 0);
    const restored = join(dir, 'restaurado.db');
    assert.equal(sp('age', ['-d', '-i', keyFile, '-o', restored, encrypted], { encoding: 'utf8', timeout: 60000 }).status, 0);
    const db = new Database(restored, { readOnly: true });
    try { assert.equal(db.prepare('PRAGMA quick_check(1)').get().quick_check, 'ok'); } finally { db.close(); }
    rmSync(keyFile, { force: true });
});

test('backup artifact itself is created wx 0600 (never a loose plaintext copy by default)', async (t) => {
    const { backup } = await makeBackup(t);
    if (process.platform !== 'win32') {
        assert.equal(statSync(backup).mode & 0o077, 0, 'backup 0600');
    }
    chmodSync(backup, 0o644);
    assert.notEqual(statSync(backup).mode & 0o077, 0, 'sanidade da sonda de modo');
});
