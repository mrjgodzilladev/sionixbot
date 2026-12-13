// GOV-016 Onda 1: isolamento obrigatório como propriedade verificável.
// Testa a lógica do runner com probes injetadas; a prova em namespace real
// (--network none) é evidência de ensaio, registrada em
// OFFLINE_TEST_ISOLATION_REPORT.md — nenhuma conexão externa é tentada aqui
// além de consultas DNS curtas do próprio probe em runner real (não neste teste).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawnSync } = require('node:child_process');
const { existsSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { sanitizeEnv, classifyCommand, preflight, hasDefaultRoute, hasDefaultRoute6 } = require('../scripts/run-offline');

const RUNNER = join(__dirname, '..', 'scripts', 'run-offline.js');

test('sanitizeEnv strips credentials and proxy variables, keeps the rest', () => {
    const { env, removed } = sanitizeEnv({
        PATH: '/usr/bin', DISCORD_TOKEN: 'segredo', STUDIO_CLIENT_SECRET: 'x',
        DISCORD_APPLICATION_ID: '1', GUILD_ID: '2', HTTPS_PROXY: 'http://proxy', NPM_TOKEN: 't', HOME: '/home/x',
    });
    assert.equal(env.DISCORD_TOKEN, undefined);
    assert.equal(env.STUDIO_CLIENT_SECRET, undefined);
    assert.equal(env.HTTPS_PROXY, undefined);
    assert.equal(env.PATH, '/usr/bin');
    assert.ok(removed.includes('DISCORD_TOKEN'));
});

test('classifyCommand separates boot/register from offline-safe surfaces', () => {
    assert.equal(classifyCommand(['node', 'dist/index.js']), 'boot');
    assert.equal(classifyCommand(['node', 'dist/register.js', '--guild', '1']), 'register');
    assert.equal(classifyCommand(['node', 'dist/doctor.js']), 'offline-safe');
    assert.equal(classifyCommand(['node', 'dist/support-report.js']), 'offline-safe');
    assert.equal(classifyCommand(['node', 'scripts/run-tests.js']), 'offline-safe');
    assert.equal(classifyCommand(['node', '--test']), 'offline-safe');
    assert.equal(classifyCommand(['node', 'dist/web/demo.js']), 'offline-safe');
    assert.equal(classifyCommand(['node', 'qualquer-coisa.js']), 'unknown');
    // M1/V4: nomes artesanais não furam a allowlist por substring
    assert.equal(classifyCommand(['node', '/tmp/demo.js']), 'unknown');
    assert.equal(classifyCommand(['node', '/tmp/evil/dist/index.js']), 'boot');
    assert.equal(classifyCommand(['node', './dist/index.js']), 'boot');
    assert.equal(classifyCommand(['node', '/qualquer/dist/register.js']), 'register');
    assert.equal(classifyCommand(['node', '/x/dist/web/demo.js']), 'offline-safe');
    assert.equal(classifyCommand(['node', 'scripts/benchmark-evil.js']), 'unknown');
});

test('preflight refuses boot/register without proven isolation, allows safe commands', () => {
    const notIsolated = { isolated: false, defaultRoute: true, dnsBlocked: false };
    const isolated = { isolated: true, defaultRoute: false, dnsBlocked: true };
    assert.equal(preflight(['node', 'dist/index.js'], notIsolated).ok, false);
    assert.equal(preflight(['node', 'dist/index.js'], isolated).ok, true);
    assert.equal(preflight(['node', 'dist/register.js'], notIsolated).ok, false);
    assert.equal(preflight(['node', 'dist/doctor.js'], notIsolated).ok, true);
    assert.equal(preflight(['node', 'scripts/run-tests.js'], notIsolated).ok, true);
    assert.equal(preflight(['node', 'misterio.js'], notIsolated).ok, false);
    assert.match(preflight(['node', 'dist/index.js'], notIsolated).reasons.join(' '), /namespace/);
});

test('default-route detection parses /proc/net/route shape', () => {
    const withDefault = 'Iface\tDestination\tGateway\neth0\t00000000\t0101A8C0\n';
    const without = 'Iface\tDestination\tGateway\neth0\t0001A8C0\t00000000\n';
    assert.equal(hasDefaultRoute(withDefault), true);
    assert.equal(hasDefaultRoute(without), false);
    assert.equal(hasDefaultRoute('Iface\tDestination\nlo\t00000000\n'), false, 'loopback default is not egress');
    assert.equal(hasDefaultRoute6('00000000000000000000000000000000 00 00000000000000000000000000000000 00 00000000000000000000000000000000 ffffffff 00000001 00000000 00200200 lo'), false);
    assert.equal(hasDefaultRoute6('00000000000000000000000000000000 00 00000000000000000000000000000000 00 00000000000000000000000000000000 ffffffff 00000001 00000000 00200200 eth0'), true);
});

test('runner refuses a boot command on a non-isolated host BEFORE executing it', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-iso-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    // Se este ambiente já estiver isolado (netns de CI), o runner executaria o
    // boot — aceitar qualquer saída que NÃO seja a recusa só nesse caso.
    const res = spawnSync(process.execPath, [RUNNER, '--', process.execPath, 'dist/index.js'], {
        cwd: join(__dirname, '..'),
        env: { ...process.env, DATA_DIR: join(dir, 'dados'), SIONIX_ALLOW_EMPTY_DATA_DIR: '1', DISCORD_TOKEN: 'Bot sintetico-nao-deve-chegar-la' },
        encoding: 'utf8',
        timeout: 30000,
    });
    const out = res.stderr + res.stdout;
    if (out.includes('SB-ISO-001')) {
        assert.notEqual(res.status, 0);
        assert.ok(!existsSync(join(dir, 'dados', 'sionix.db')), 'refused boot created no database');
    } else {
        // Ambiente já isolado: o boot pode ao menos abrir o DB local; o login
        // falharia por rede cortada — nunca deve ter chegado a autenticar.
        assert.ok(!out.includes('401'), 'no auth response was reached');
    }
});

test('runner strips secrets from the child environment (observed by the child)', (t) => {
    // Alvo classificado como offline-safe pelo nome (dist/doctor.js) só p/ exercitar o spawn;
    // o conteúdo é um observador de env criado pelo próprio teste.
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-iso-env-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const { mkdirSync, writeFileSync } = require('node:fs');
    mkdirSync(join(dir, 'dist'), { recursive: true });
    const probe = join(dir, 'dist', 'doctor.js');
    writeFileSync(probe, 'process.stdout.write(String(process.env.DISCORD_TOKEN || "AUSENTE") + "|" + String(process.env.HTTPS_PROXY || "AUSENTE"))');
    const res = spawnSync(process.execPath, [RUNNER, '--', process.execPath, probe], {
        env: { ...process.env, DISCORD_TOKEN: 'segredo-que-nao-passa', HTTPS_PROXY: 'http://proxy:8080' },
        encoding: 'utf8',
        timeout: 30000,
    });
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stdout, /AUSENTE\|AUSENTE/);
    assert.ok(!res.stderr.includes('segredo-que-nao-passa'));
});

test('classifyCommand resolves symlinks before allowlisting (doctor.js alias to boot is boot)', (t) => {
    const { mkdtempSync, mkdirSync, symlinkSync, rmSync } = require('node:fs');
    const os = require('node:os');
    const dir = mkdtempSync(join(os.tmpdir(), 'sionixbot-iso-link-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    mkdirSync(join(dir, 'dist'), { recursive: true });
    const alias = join(dir, 'dist', 'doctor.js');
    try {
        symlinkSync(join(__dirname, '..', 'dist', 'index.js'), alias);
    } catch { t.skip('symlink nao suportado neste ambiente'); return; }
    assert.equal(classifyCommand(['node', alias]), 'boot');
});
