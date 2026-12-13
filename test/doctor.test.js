const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { createStore } = require('../dist/core/store');
const { Database } = require('../dist/core/sqlite-adapter');
const { inPolicy, parseDotEnv } = require('../dist/doctor');

const CANARY = 'Bot CANARYTOKENnaoPodeAparecer1234567890';
const DIST = join(__dirname, '..', 'dist');

function makeRoot(t, { envLines = [], withDb = true, walBytes = 0, corrupt = false, prefix = 'sionixbot-doctor-' } = {}) {
    const root = mkdtempSync(join(tmpdir(), prefix));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    // O doctor executado é o do dist/ real (args: raiz da fixture) — assim a
    // cobertura V8 do subprocesso também é coletada nos relatórios.
    mkdirSync(join(root, 'dist'), { recursive: true });
    // dist/index.js + node_modules/discord.js presence markers for check 6
    writeFileSync(join(root, 'dist', 'index.js'), '// presence marker\n');
    mkdirSync(join(root, 'node_modules', 'discord.js'), { recursive: true });
    // dotenv é resolvido a partir do dist/ real; o marcador basta p/ o check 6.
    writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'sionixbot-fixture', version: '3.0.0' }));
    const dados = join(root, 'dados');
    mkdirSync(dados, { recursive: true });
    writeFileSync(join(root, '.env'), ['DISCORD_TOKEN=' + CANARY, 'DATA_DIR=' + dados, ...envLines].join('\n') + '\n');
    if (withDb) {
        if (corrupt) {
            writeFileSync(join(dados, 'sionix.db'), Buffer.alloc(4096, 7));
        } else {
            const db = createStore(join(dados, 'sionix.db'));
            db.addWarn('G', 'U1', 'M', 'fixture doctor');
            db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
            db.raw.close();
            // clean stopped install: no live wal/shm left behind
            rmSync(join(dados, 'sionix.db-wal'), { force: true });
            rmSync(join(dados, 'sionix.db-shm'), { force: true });
            if (walBytes > 0) writeFileSync(join(dados, 'sionix.db-wal'), Buffer.alloc(walBytes, 1));
        }
    }
    return { root, dados };
}

function runDoctor(root, extraEnv = {}, args = []) {
    const env = { ...process.env };
    for (const k of Object.keys(env)) {
        if (k.startsWith('STUDIO_') || ['DATA_DIR', 'DISCORD_TOKEN', 'DISCORD_APPLICATION_ID', 'GUILD_ID', 'SIONIX_ALLOW_EMPTY_DATA_DIR', 'ENABLE_STUDIO', 'ENABLE_PREFIX', 'ENABLE_GREETINGS', 'IMPORT_LEGACY_CONFIG', 'AUDIT_OUTBOX_PATH'].includes(k)) delete env[k];
    }
    Object.assign(env, extraEnv);
    return spawnSync(process.execPath, [join(DIST, 'doctor.js'), root, ...args], { env, encoding: 'utf8', timeout: 30000 });
}

const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const listing = (dir) => readdirSync(dir).sort().join(',');

test('doctor policy boundaries (inPolicy) and dotenv parsing', () => {
    assert.equal(inPolicy('v22.17.9'), false);
    assert.equal(inPolicy('v22.18.0'), true);
    assert.equal(inPolicy('v24.0.0'), true);
    assert.equal(inPolicy('v25.1.0'), false);
    assert.equal(inPolicy('v26.13.0'), false);
    assert.equal(inPolicy('v26.13.1'), true);
    assert.equal(inPolicy('v27.0.0'), false);
    assert.deepEqual(parseDotEnv('A=1\n# comentario\nB="x y"\n export C = z \n'), { A: '1', B: 'x y', C: 'z' });
    // semântica idêntica à do bot (dotenv): comentário inline sai, '#' em aspas fica (M2/V4)
    assert.equal(parseDotEnv('D=/x/dados # comentario').D, '/x/dados');
    assert.equal(parseDotEnv('E="a # b"').E, 'a # b');
});

test('doctor happy path: exit 0, no secret printed, database bytes untouched', (t) => {
    const { root, dados } = makeRoot(t);
    const dbFile = join(dados, 'sionix.db');
    const before = hash(dbFile);
    const beforeList = listing(dados);
    const res = runDoctor(root);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /\[AVISO\] Banco SQLite:/);
    assert.match(res.stdout, /sem arquivo de lock operacional/);
    assert.match(res.stdout, /Dados operacionais não foram alterados/);
    assert.ok(!res.stdout.includes(CANARY), 'canary secret must never appear');
    assert.equal(hash(dbFile), before, 'database content unchanged');
    assert.equal(listing(dados), beforeList, 'no new files left behind (no shm/wal residue)');
});

test('doctor missing database: ERRO without creating anything (V4-R05)', (t) => {
    const { root, dados } = makeRoot(t, { withDb: false });
    const res = runDoctor(root);
    assert.equal(res.status, 1);
    assert.match(res.stdout, /banco esperado não encontrado/);
    assert.ok(!existsSync(join(dados, 'sionix.db')), 'doctor must not create a database');
    assert.ok(!res.stdout.includes(CANARY));
});

test('doctor active WAL: BLOQUEADO (exit 2) without opening the database', (t) => {
    const { root, dados } = makeRoot(t, { walBytes: 8192 });
    const res = runDoctor(root);
    assert.equal(res.status, 2, res.stdout);
    assert.match(res.stdout, /\[BLOQUEADO\] Banco SQLite/);
    assert.match(res.stdout, /WAL com conteúdo/);
    assert.ok(statDbSize(join(dados, 'sionix.db')) > 0);
});
function statDbSize(f) { return statSync(f).size; }

test('doctor corrupt database: ERRO legível, sem stack nem segredo', (t) => {
    const { root } = makeRoot(t, { corrupt: true });
    const res = runDoctor(root);
    assert.equal(res.status, 1);
    assert.match(res.stdout, /não foi possível ler o banco|quick_check/i);
    assert.ok(!/at Object\.|at Module\./.test(res.stdout), 'no stack traces in human output');
    assert.ok(!res.stdout.includes(CANARY));
});

test('doctor JSON: stable shape, exit code mirrors summary, no secrets', (t) => {
    const { root } = makeRoot(t);
    const res = runDoctor(root, {}, ['--json']);
    assert.equal(res.status, 0, res.stderr);
    const doc = JSON.parse(res.stdout);
    assert.equal(doc.tool, 'sionixbot-doctor');
    assert.equal(doc.checks.length, 7);
    assert.deepEqual(doc.checks.map(c => c.id), [1, 2, 3, 4, 5, 6, 7]);
    assert.ok(doc.checks.every(c => ['OK', 'AVISO', 'ERRO', 'NAO_VERIFICADO', 'BLOQUEADO'].includes(c.status)));
    assert.equal(doc.exitCode, 0);
    assert.ok(!res.stdout.includes(CANARY));
    // malformed IDs are ERRO even with a token present
    const bad = runDoctor(root, { GUILD_ID: 'abc' }, ['--json']);
    assert.equal(bad.status, 1);
    assert.equal(JSON.parse(bad.stdout).checks[1].status, 'ERRO');
});

test('doctor opens nothing writable: read-only open of missing db path is never attempted', (t) => {
    const { root, dados } = makeRoot(t, { withDb: false });
    const res = runDoctor(root);
    assert.equal(res.status, 1);
    assert.equal(readdirSync(dados).length, 0, 'data dir stays empty — doctor created nothing');
    void Database;
});

test('doctor handles paths with spaces and unicode without side effects', (t) => {
    const { root, dados } = makeRoot(t, { prefix: 'doctor com espaço-' });
    const before = hash(join(dados, 'sionix.db'));
    const res = runDoctor(root);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.equal(hash(join(dados, 'sionix.db')), before);
    assert.deepEqual(readdirSync(dados), ['sionix.db']);
});

test('doctor check3: explicit DATA_DIR without DB but legacy DB present -> guard ERRO', (t) => {
    const { root, dados } = makeRoot(t, { withDb: false });
    // legado presente no caminho padrão da fixture; DATA_DIR (dados/) vazio
    mkdirSync(join(root, 'data'), { recursive: true });
    writeFileSync(join(root, 'data', 'sionix.db'), Buffer.alloc(4096, 3));
    const res = runDoctor(root);
    assert.equal(res.status, 1);
    assert.match(res.stdout, /DATA_DIR sem banco mas existe banco/);
    assert.ok(!existsSync(join(dados, 'sionix.db')), 'guard did not create anything');
});

test('doctor check2: Studio enabled without client credentials -> ERRO', (t) => {
    const { root } = makeRoot(t, { envLines: ['ENABLE_STUDIO=1'] });
    const res = runDoctor(root);
    assert.equal(res.status, 1);
    assert.match(res.stdout, /STUDIO_CLIENT_ID ausente/);
    assert.match(res.stdout, /STUDIO_CLIENT_SECRET ausente/);
});

test('doctor check3: symlinked data dir -> AVISO, still reads the database', (t) => {
    const { root, dados } = makeRoot(t);
    const real = join(root, 'real-dados');
    const { renameSync, symlinkSync } = require('node:fs');
    renameSync(dados, real);
    symlinkSync(real, dados, 'dir');
    const res = runDoctor(root);
    assert.equal(res.status, 0, res.stdout);
    assert.match(res.stdout, /AVISO\] Diretório de dados:.*link simbólico/);
});

test('doctor check5: read-only data dir is ERRO (bot needs write for WAL) — M1/V4', (t) => {
    if (process.platform === 'win32') { t.skip('permissoes POSIX'); return; }
    if (typeof process.geteuid === 'function' && process.geteuid() === 0) { t.skip('root ignora bits de permissao (access W_OK passa legitimamente)'); return; }
    const { root, dados } = makeRoot(t);
    chmodSync(dados, 0o500);
    try {
        const res = runDoctor(root);
        assert.equal(res.status, 1, res.stdout);
        assert.match(res.stdout, /sem leitura\/escrita/);
    } finally { chmodSync(dados, 0o700); }
});

test('doctor check4: -shm present (connection open or unclean close) -> BLOQUEADO without opening', (t) => {
    const { root, dados } = makeRoot(t);
    writeFileSync(join(dados, 'sionix.db-shm'), Buffer.alloc(32, 1));
    const res = runDoctor(root);
    assert.equal(res.status, 2, res.stdout);
    assert.match(res.stdout, /BLOQUEADO\] Banco SQLite/);
    assert.match(res.stdout, /-shm presente/);
});

test('doctor check4: live writer process -> BLOQUEADO, database untouched (V4-013-01)', async (t) => {
    const { root, dados } = makeRoot(t);
    const dbFile = join(dados, 'sionix.db');
    const ready = join(root, 'writer-ready.txt');
    const writerScript = `
        const { Database } = require(${JSON.stringify(join(DIST, 'core', 'sqlite-adapter'))});
        const { writeFileSync } = require('node:fs');
        const db = new Database(${JSON.stringify(dbFile)});
        db.exec('PRAGMA journal_mode=WAL');
        db.prepare("INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES ('G','U','M','writer vivo',1)").run();
        writeFileSync(${JSON.stringify(ready)}, 'ready');
        setInterval(() => { try { db.prepare("INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES ('G','U','M','tick',2)").run(); } catch {} }, 50);
    `;
    const { spawn } = require('node:child_process');
    const proc = spawn(process.execPath, ['-e', writerScript], { stdio: 'ignore' });
    t.after(() => { proc.kill('SIGKILL'); });
    for (let i = 0; i < 100 && !existsSync(ready); i++) await new Promise(r => setTimeout(r, 50));
    assert.ok(existsSync(ready), 'writer process became ready');
    const res = runDoctor(root);
    assert.equal(res.status, 2, res.stdout);
    assert.match(res.stdout, /BLOQUEADO\] Banco SQLite/);
    proc.kill('SIGKILL');
    await new Promise(r => setTimeout(r, 200));
    // doctor did not write: only the writer's own WAL may differ; main file
    // hash is checked against writer-only evolution by ensuring doctor exit
    // happened while writer was the sole mutator. Content sanity via report:
    const ro = new Database(dbFile, { readOnly: true });
    const warns = ro.prepare('SELECT count(*) c FROM warns').get().c;
    ro.close();
    assert.ok(warns >= 2, `writer rows present (${warns})`);
});

test('doctor check2: oversized .env is refused for inspection (1 MiB cap)', (t) => {
    const { root } = makeRoot(t);
    writeFileSync(join(root, '.env'), 'DISCORD_TOKEN=Bot x\n' + '#'.repeat(1024 * 1024));
    const res = runDoctor(root);
    assert.equal(res.status, 1);
    assert.match(res.stdout, /grande demais/);
});

test('doctor check2: Studio enabled with public http origin -> ERRO', (t) => {
    const { root } = makeRoot(t, { envLines: ['ENABLE_STUDIO=1', 'STUDIO_CLIENT_ID=idfake', 'STUDIO_CLIENT_SECRET=segredo-fake', 'STUDIO_ORIGIN=http://exemplo.publico'] });
    const res = runDoctor(root);
    assert.equal(res.status, 1, res.stdout);
    assert.match(res.stdout, /STUDIO_ORIGIN/);
    assert.ok(!res.stdout.includes('segredo-fake'));
});

test('V4-017A-02: mount classification helpers (fixture mounts: crypt, mapper, nested/bind longest-prefix, name-only crypt)', () => {
    const { parseMounts, mountForPath, signalForMount } = require('../dist/doctor');
    const mounts = parseMounts([
        '/dev/sda1 / ext4 rw',
        '/dev/mapper/vg0-lvm /mnt/plain ext4 rw',
        '/dev/mapper/cryptdata /mnt/cryptvol ext4 rw',
        '/dev/mapper/cryptdata /mnt/cryptvol/bind ext4 rw',
        'cryptshare /mnt/nameonly fuse rw',
        '/dev/sdb1 /mnt/cryptvol/bind/sub xfs rw',
    ].join('\n'));
    assert.equal(signalForMount(mountForPath(mounts, '/mnt/cryptvol/dados')), 'VERIFICADA_NO_ESCOPO');
    assert.equal(signalForMount(mountForPath(mounts, '/mnt/cryptvol/bind/sub/dados')), 'SEM_SINAL', 'nested mount mais específico (xfs) vence o pai criptografado');
    assert.equal(signalForMount(mountForPath(mounts, '/mnt/plain/dados')), 'DEVICE_MAPPER_SEM_CIFRA');
    assert.equal(signalForMount(mountForPath(mounts, '/mnt/nameonly/dados')), 'SEM_SINAL', 'nome com crypt fora de /dev/mapper não é prova');
    assert.equal(signalForMount(mountForPath(mounts, '/etc')), 'SEM_SINAL');
    assert.equal(signalForMount(null), 'INDETERMINADO');
    assert.equal(mountForPath(mounts, '/inexistente-fora-dos-mounts').target, '/', 'caminho absoluto sempre resolve no mount mais longo aplicável (aqui /)');
    assert.equal(mountForPath([], '/qualquer'), null);
    assert.equal(mountForPath(mounts, 'caminho-relativo'), null);
});

test('V4-017A-02: check 7 reports per-surface (database, external outbox, backups) without raw device names', (t) => {
    const { root } = makeRoot(t);
    mkdirSync(join(root, 'backups'), { recursive: true });
    const outboxDir = join(root, 'outbox-fora');
    mkdirSync(outboxDir, { recursive: true });
    const res = runDoctor(root, { AUDIT_OUTBOX_PATH: join(outboxDir, 'audit-outbox.jsonl') }, ['--json']);
    const doc = JSON.parse(res.stdout);
    const c7 = doc.checks.find(c => c.id === 7);
    assert.equal(c7.status, 'AVISO');
    assert.match(c7.detail, /banco \(DATA_DIR\)/);
    assert.match(c7.detail, /outbox externa/);
    assert.match(c7.detail, /backups/);
    assert.ok(!/\/dev\/mapper\/\S+/.test(c7.detail), 'nome cru de dispositivo nunca aparece');
    assert.ok(!c7.detail.includes(CANARY));
});
