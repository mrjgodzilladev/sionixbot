// GOV-014 Etapa Q: exclusividade operacional com processos reais.
// Cada cenário usa diretórios temporários próprios e processos filhos
// (scripts/gov014-runtime-child.js — fora de test/ p/ não ser descoberto
// pelo runner, que executa todo .js sob test/); nada toca a instalação principal.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { probeInstanceLock } = require('../dist/core/instance-lock');

const CHILD = join(__dirname, '..', 'scripts', 'gov014-runtime-child.js');
const REPO = join(__dirname, '..');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function fixture(t) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-lock-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    return dir;
}
function childEnv(dataDir) {
    const env = { ...process.env };
    env.SIONIX_ALLOW_EMPTY_DATA_DIR = '1'; // fixture sintética nova (guarda anti-vazio ciente)
    env.DATA_DIR = dataDir;
    env.DISCORD_TOKEN = 'Bot fake-nao-conecta';
    return env;
}
function spawnHold(dataDir, readyFile) {
    const proc = spawn(process.execPath, [CHILD, 'hold', readyFile], { env: childEnv(dataDir), stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    proc.stderr.on('data', d => { err += d; });
    proc.errText = () => err;
    return proc;
}
async function waitReady(proc, readyFile) {
    for (let i = 0; i < 200; i++) {
        if (existsSync(readyFile)) return;
        if (proc.exitCode !== null) throw new Error('child saiu antes do ready: ' + (proc.errText?.() || ''));
        await sleep(50);
    }
    throw new Error('timeout esperando ready do filho');
}
function tryBoot(dataDir) {
    return spawnSync(process.execPath, [CHILD, 'boot'], { env: childEnv(dataDir), encoding: 'utf8', timeout: 30000 });
}
const hash = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');

test('second runtime over the same DATA_DIR is refused (SB-LOCK-001) without touching data; first exits cleanly and frees', async (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'dados');
    const ready = join(dir, 'ready.txt');
    const a = spawnHold(dados, ready);
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    const dbFile = join(dados, 'sionix.db');
    const before = hash(dbFile);
    const b = tryBoot(dados);
    assert.notEqual(b.status, 0);
    assert.match(b.stderr + b.stdout, /SB-LOCK-001/);
    assert.match(b.stderr + b.stdout, /Outra instância/);
    assert.equal(hash(dbFile), before, 'refused boot did not touch the database');
    a.kill('SIGTERM');
    const exitCode = await new Promise(r => a.on('close', r));
    assert.equal(exitCode, 0, 'graceful SIGTERM exit');
    const b2 = tryBoot(dados);
    assert.equal(b2.status, 0, b2.stderr);
    assert.match(b2.stdout, /BOOT_OK/);
});

test('SIGKILLed holder releases the lock (no stale-file problem); repeated crashes stay consistent', async (t) => {
    for (let round = 0; round < 3; round++) {
        const dir = fixture(t);
        const dados = join(dir, 'dados');
        const ready = join(dir, 'ready.txt');
        const a = spawnHold(dados, ready);
        await waitReady(a, ready);
        a.kill('SIGKILL');
        await new Promise(r => a.on('close', r));
        // arquivo de lock pode restar, mas a posse morreu com o processo:
        assert.equal(probeInstanceLock(dados), 'free', `round ${round}: residual file is not a held lock`);
        const b = tryBoot(dados);
        assert.equal(b.status, 0, b.stderr);
    }
});

test('equivalent paths (symlink alias and dot-dot) hit the same exclusivity domain', async (t) => {
    const dir = fixture(t);
    const real = join(dir, 'real');
    mkdirSync(real, { recursive: true });
    const alias = join(dir, 'alias');
    symlinkSync(real, alias, 'dir');
    const ready = join(dir, 'ready.txt');
    const a = spawnHold(real, ready);
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    assert.notEqual(tryBoot(alias).status, 0, 'symlink alias refused');
    assert.notEqual(tryBoot(join(dir, 'real', '..', 'real')).status, 0, 'dot-dot alias refused');
    a.kill('SIGTERM');
    await new Promise(r => a.on('close', r));
});

test('independent DATA_DIRs boot in parallel (separate installations)', async (t) => {
    const dir = fixture(t);
    const a = spawnHold(join(dir, 'um'), join(dir, 'r1.txt'));
    const b = spawnHold(join(dir, 'dois'), join(dir, 'r2.txt'));
    t.after(() => { for (const p of [a, b]) { try { p.kill('SIGKILL'); } catch { /* ok */ } } });
    await Promise.all([waitReady(a, join(dir, 'r1.txt')), waitReady(b, join(dir, 'r2.txt'))]);
    a.kill('SIGTERM'); b.kill('SIGTERM');
    await Promise.all([new Promise(r => a.on('close', r)), new Promise(r => b.on('close', r))]);
});

test('doctor during live runtime: check4 BLOQUEADO with lock message, other checks continue; after exit, doctor acquires', async (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'dados');
    const ready = join(dir, 'ready.txt');
    const a = spawnHold(dados, ready);
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    const env = { ...process.env, DISCORD_TOKEN: 'Bot fake', DATA_DIR: dados };
    delete env.SIONIX_ALLOW_EMPTY_DATA_DIR;
    const locked = spawnSync(process.execPath, [join(REPO, 'dist/doctor.js'), REPO], { env, encoding: 'utf8', timeout: 30000 });
    assert.match(locked.stdout, /BLOQUEADO\] Banco SQLite/);
    assert.match(locked.stdout, /SB-LOCK-001|outra instância/);
    assert.match(locked.stdout, /Ambiente:/, 'independent checks still ran');
    a.kill('SIGTERM');
    await new Promise(r => a.on('close', r));
    const free = spawnSync(process.execPath, [join(REPO, 'dist/doctor.js'), REPO], { env, encoding: 'utf8', timeout: 30000 });
    assert.equal(free.status, 0, free.stdout);
    assert.match(free.stdout, /exclusividade operacional detida durante a leitura/);
});

test('restore refuses while instance holds the lock; online backup remains compatible', async (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'dados');
    const ready = join(dir, 'ready.txt');
    const a = spawnHold(dados, ready);
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    const backupOut = join(dir, 'backup.db');
    const backup = spawnSync(process.execPath, [join(REPO, 'dist/data-cli.js'), 'backup', join(dados, 'sionix.db'), backupOut], { encoding: 'utf8', timeout: 30000 });
    assert.equal(backup.status, 0, backup.stderr);
    const restore = spawnSync(process.execPath, [join(REPO, 'dist/data-cli.js'), 'restore', backupOut, join(dados, 'restored.db')], { encoding: 'utf8', timeout: 30000 });
    assert.notEqual(restore.status, 0);
    assert.match(restore.stderr + restore.stdout, /SB-LOCK-001/);
    assert.ok(!existsSync(join(dados, 'restored.db')), 'no partial restore target created');
    a.kill('SIGTERM');
    await new Promise(r => a.on('close', r));
    const ok = spawnSync(process.execPath, [join(REPO, 'dist/data-cli.js'), 'restore', backupOut, join(dados, 'restored.db')], { encoding: 'utf8', timeout: 30000 });
    assert.equal(ok.status, 0, ok.stderr);
});

test('commands:register under held lock shows SB-LOCK-001 cause (not the generic failure)', async (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'dados');
    const ready = join(dir, 'ready.txt');
    const a = spawnHold(dados, ready);
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    const env = {
        ...process.env,
        DATA_DIR: dados, DISCORD_TOKEN: 'Bot fake-registro', GUILD_ID: '100000000000000001',
        DISCORD_APPLICATION_ID: '100000000000000099', SIONIX_ALLOW_EMPTY_DATA_DIR: '1',
    };
    const res = spawnSync(process.execPath, [join(REPO, 'dist/register.js'), '--guild', '100000000000000001', '--app', '100000000000000099'], { env, encoding: 'utf8', timeout: 30000 });
    assert.notEqual(res.status, 0);
    assert.match(res.stderr + res.stdout, /SB-LOCK-001/);
    a.kill('SIGTERM');
    await new Promise(r => a.on('close', r));
});

test('corrupt lock file fails closed with SB-LOCK-002 (not mistaken for another instance)', (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'dados');
    mkdirSync(dados, { recursive: true });
    const { writeFileSync: wf } = require('node:fs');
    wf(join(dados, '.sionix.lock.db'), Buffer.alloc(64, 9));
    const res = tryBoot(dados);
    assert.notEqual(res.status, 0);
    assert.match(res.stderr + res.stdout, /SB-LOCK-002/);
    assert.ok(!existsSync(join(dados, 'sionix.db')), 'no database created on corrupt lock');
});

test('exclusivity lasts through slow shutdown: new boot refused until previous fully exits', async (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'dados');
    const ready = join(dir, 'ready.txt');
    const a = spawn(process.execPath, [CHILD, 'hold-slowstop', ready], { env: childEnv(dados), stdio: ['ignore', 'pipe', 'pipe'] });
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    a.kill('SIGTERM');
    await sleep(300); // A ainda drenando (nao liberou)
    const during = tryBoot(dados);
    assert.notEqual(during.status, 0);
    assert.match(during.stderr + during.stdout, /SB-LOCK-001/);
    await new Promise(r => a.on('close', r));
    const after = tryBoot(dados);
    assert.equal(after.status, 0, after.stderr);
});

test('documented limit: replacing the held lock file externally splits the domain (requires deliberate tampering)', async (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'dados');
    const ready = join(dir, 'ready.txt');
    const a = spawnHold(dados, ready);
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    const { renameSync } = require('node:fs');
    renameSync(join(dados, '.sionix.lock.db'), join(dados, '.sionix.lock.db.moved'));
    // B adquire um NOVO arquivo no caminho original enquanto A detém o inode renomeado.
    // Isto exige intervenção deliberada de quem controla o diretório — limite documentado,
    // não um bypass acidental (ver SINGLE_INSTANCE_REPORT).
    const b = tryBoot(dados);
    assert.equal(b.status, 0, 'split-brain after external rename (documented limit)');
    a.kill('SIGTERM');
    await new Promise(r => a.on('close', r));
});

test('shared AUDIT_OUTBOX_PATH outside DATA_DIR is refused for the second installation (SB-LOCK-003)', async (t) => {
    const dir = fixture(t);
    const dadosA = join(dir, 'inst-a');
    const dadosB = join(dir, 'inst-b');
    const sharedOutbox = join(dir, 'compartilhada', 'audit-outbox.jsonl');
    const ready = join(dir, 'ready.txt');
    const envA = { ...childEnv(dadosA), AUDIT_OUTBOX_PATH: sharedOutbox };
    const a = spawn(process.execPath, [CHILD, 'hold', ready], { env: envA, stdio: ['ignore', 'pipe', 'pipe'] });
    let aErr = '';
    a.stderr.on('data', d => { aErr += d; });
    a.stdout.on('data', d => { aErr += d; });
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    assert.match(aErr, /protegido por exclusividade própria/, 'first boot warns + guards');
    const b = spawnSync(process.execPath, [CHILD, 'boot'], {
        env: { ...childEnv(dadosB), AUDIT_OUTBOX_PATH: sharedOutbox }, encoding: 'utf8', timeout: 30000,
    });
    assert.notEqual(b.status, 0);
    assert.match(b.stderr + b.stdout, /SB-LOCK-003/);
    a.kill('SIGTERM');
    await new Promise(r => a.on('close', r));
    // GOV-017A §25.3: reutilização SEQUENCIAL por outra instalação também é
    // recusada (identidade da outbox) — nada é reaproveitado/movido/apagado.
    const b2 = spawnSync(process.execPath, [CHILD, 'boot'], {
        env: { ...childEnv(dadosB), AUDIT_OUTBOX_PATH: sharedOutbox }, encoding: 'utf8', timeout: 30000,
    });
    assert.notEqual(b2.status, 0, b2.stderr);
    assert.match(b2.stderr + b2.stdout, /SB-LOCK-004/);
});

test('same installation reboots with its own custom outbox (owner identity matches)', async (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'inst-unica');
    const sharedOutbox = join(dir, 'outbox-propria', 'audit-outbox.jsonl');
    const ready = join(dir, 'ready2.txt');
    const env = { ...childEnv(dados), AUDIT_OUTBOX_PATH: sharedOutbox };
    const a = spawn(process.execPath, [CHILD, 'hold', ready], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    t.after(() => { try { a.kill('SIGKILL'); } catch { /* ok */ } });
    await waitReady(a, ready);
    a.kill('SIGTERM');
    await new Promise(r => a.on('close', r));
    const again = spawnSync(process.execPath, [CHILD, 'boot'], { env, encoding: 'utf8', timeout: 30000 });
    assert.equal(again.status, 0, again.stderr + again.stdout);
    assert.match(again.stdout, /BOOT_OK/);
});

test('foreign outbox owner marker is never overwritten or deleted on refusal (SB-LOCK-004)', (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'inst-nova');
    const outboxDir = join(dir, 'outbox-alheia');
    mkdirSync(outboxDir, { recursive: true });
    const marker = join(outboxDir, '.sionix-outbox-owner');
    const markerContent = JSON.stringify({ v: 1, installIdHash: 'f'.repeat(64), createdAt: '2026-01-01T00:00:00.000Z' }) + '\n';
    writeFileSync(marker, markerContent, { mode: 0o600 });
    const outboxFile = join(outboxDir, 'audit-outbox.jsonl');
    writeFileSync(outboxFile, '{"opId":"registro-alheio"}\n', { mode: 0o600 });
    const res = spawnSync(process.execPath, [CHILD, 'boot'], {
        env: { ...childEnv(dados), AUDIT_OUTBOX_PATH: outboxFile }, encoding: 'utf8', timeout: 30000,
    });
    assert.notEqual(res.status, 0);
    assert.match(res.stderr + res.stdout, /SB-LOCK-004/);
    assert.equal(readFileSync(marker, 'utf8'), markerContent, 'marcador intacto');
    assert.equal(readFileSync(outboxFile, 'utf8'), '{"opId":"registro-alheio"}\n', 'registros intactos');
});

test('shutdown releases lock even when closeStore or destroyClient fail', async () => {
    const { createShutdown } = require('../dist/core/lifecycle');
    const order = [];
    const failing = createShutdown({
        stopJobs: async () => { order.push('jobs'); },
        destroyClient: async () => { order.push('destroy'); throw new Error('destroy falhou'); },
        closeStore: () => { order.push('close'); throw new Error('close falhou'); },
        releaseLock: () => { order.push('release'); },
        drainTimeoutMs: 100,
    });
    await assert.rejects(failing(), /destroy falhou|close falhou/);
    assert.deepEqual(order, ['jobs', 'destroy', 'close', 'release']);
});

test('outbox path inside DATA_DIR via symlink alias does not false-trigger the shared-outbox guard', async (t) => {
    const dir = fixture(t);
    const dados = join(dir, 'dados');
    mkdirSync(dados, { recursive: true });
    const aliasDir = join(dir, 'atalho');
    const { symlinkSync } = require('node:fs');
    symlinkSync(dados, aliasDir, 'dir');
    const res = spawnSync(process.execPath, [CHILD, 'boot'], {
        env: { ...childEnv(dados), AUDIT_OUTBOX_PATH: join(aliasDir, 'audit-outbox.jsonl'), SIONIX_ALLOW_EMPTY_DATA_DIR: '1' },
        encoding: 'utf8', timeout: 30000,
    });
    assert.equal(res.status, 0, res.stderr + res.stdout);
    assert.match(res.stdout, /BOOT_OK/);
});
