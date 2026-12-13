// Runner oficial de ensaios offline (GOV-016 Onda 1, V4-016-02).
//
// Uso: node scripts/run-offline.js [--timeout-ms N] -- <comando...>
//   ex.: node scripts/run-offline.js -- node scripts/run-tests.js
//        node scripts/run-offline.js --timeout-ms 30000 -- node dist/index.js   (só em netns)
//
// Garantias verificáveis antes de executar qualquer coisa:
// 1. Credenciais/proxy herdados são removidos do ambiente do filho
//    (token fictício NÃO é isolamento — quem protege é o namespace).
// 2. Comandos capazes de estabelecer conexão externa (boot do bot,
//    registro de comandos) são RECUSADOS fora de um namespace de rede
//    sem rota default — sem fallback silencioso para o host com egress.
// 3. Em namespace isolado, a ausência de egress é sondada (DNS + rota),
//    não presumida; subprocessos herdam o mesmo namespace/env saneado e
//    são encerrados pelo grupo ao fim/timeout.
const { spawn } = require('node:child_process');
const dns = require('node:dns').promises;
const fs = require('node:fs');
const net = require('node:net');

const SECRET_KEYS = [
    'DISCORD_TOKEN', 'DISCORD_APPLICATION_ID', 'GUILD_ID',
    'STUDIO_CLIENT_SECRET', 'STUDIO_CLIENT_ID', 'STUDIO_OPERATOR_ID',
    'HTTP_PROXY', 'HTTPS_PROXY', 'http_proxy', 'https_proxy', 'ALL_PROXY', 'all_proxy',
    'FTP_PROXY', 'ftp_proxy', 'npm_config_proxy', 'npm_config_https_proxy',
    'NPM_TOKEN', 'NODE_AUTH_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN',
];

// Allowlist por argv[1] NORMALIZADO (igualdade ou sufixo '/'+prefixo):
// substring solta ('demo.js') aceitava caminhos artesanais como
// /tmp/demo.js → symlink p/ o boot real (M1/V4-016).
const SAFE_SCRIPTS = [
    'scripts/run-tests.js', 'scripts/qa-engine-run.js', 'scripts/check-docs.js',
    'scripts/coverage-report.js', 'scripts/run-offline.js',
    'scripts/benchmark.js', 'scripts/benchmark-phase2.js', 'scripts/benchmark-profiles.js',
    'scripts/benchmark-studio.js', 'scripts/stability-phase4.js', 'scripts/benchmark-privacy.js',
    'dist/doctor.js', 'dist/support-report.js', 'dist/privacy-plan.js', 'dist/privacy-executor.js', 'dist/retention-plan.js',
    'dist/data-cli.js', 'dist/web/demo.js',
];

function sanitizeEnv(env = process.env) {
    const out = { ...env };
    const removed = [];
    for (const key of SECRET_KEYS) {
        if (key in out) { delete out[key]; removed.push(key); }
    }
    return { env: out, removed };
}

function classifyCommand(argv) {
    // Resolve symlink ANTES de classificar: um apelido 'doctor.js' apontando
    // p/ o boot real não pode herdar offline-safe pelo nome (M1/V4-016C).
    let script = String(argv[1] || '').replace(/^\.\//, '');
    try { script = fs.realpathSync(script); } catch { /* caminho inexistente: classifica pelo texto */ }
    const slash = script.lastIndexOf('/');
    const base = slash >= 0 ? script.slice(slash + 1) : script;
    const dirPart = slash >= 0 ? script.slice(0, slash) : '';
    const isDist = dirPart === 'dist' || dirPart.endsWith('/dist');
    if (base === 'index.js' && isDist) return 'boot';
    if (base === 'register.js' && isDist) return 'register';
    if (SAFE_SCRIPTS.some(p => script === p || script.endsWith('/' + p))) return 'offline-safe';
    if (argv[0] === 'node' && String(argv[1] || '').startsWith('--test')) return 'offline-safe';
    return 'unknown';
}

function hasDefaultRoute(routeText) {
    // Rota default via loopback (lo) NÃO é egress: namespaces sem rede ganham
    // uma ::/0 (e às vezes 0.0.0.0/0) pelo lo — ignorar a interface lo.
    return String(routeText || '').split('\n').some(line => {
        const f = line.trim().split(/\s+/);
        return f[0] !== 'lo' && f[1] === '00000000';
    });
}
function hasDefaultRoute6(route6Text) {
    return String(route6Text || '').split('\n').some(line => {
        const f = line.trim().split(/\s+/);
        return f[f.length - 1] !== 'lo' && f[0] === '00000000000000000000000000000000';
    });
}

async function probeNetwork({ lookup = (h) => dns.lookup(h), routeReader = null, route6Reader = null } = {}) {
    let defaultRoute = null;
    try {
        const text = routeReader ? routeReader() : fs.readFileSync('/proc/net/route', 'utf8');
        defaultRoute = hasDefaultRoute(text);
        if (!defaultRoute) {
            // Egress só-IPv6: rota default ::/0 também conta (não basta olhar IPv4).
            try {
                const text6 = route6Reader ? route6Reader() : fs.readFileSync('/proc/net/ipv6_route', 'utf8');
                defaultRoute = hasDefaultRoute6(text6);
            } catch { /* sem ipv6_route: mantém o veredito IPv4 */ }
        }
    } catch { defaultRoute = null; }
    let dnsBlocked = null;
    try {
        await Promise.race([
            lookup('discord.com'),
            new Promise((_, reject) => { const t = setTimeout(() => reject(new Error('probe timeout')), 1500); t.unref?.(); }),
        ]);
        dnsBlocked = false;
    } catch { dnsBlocked = true; }
    // Isolado = sem rota default E DNS bloqueado (um sinal só não basta:
    // ausência de DNS com rota aberta é egress por IP; rota sem DNS ainda é egress).
    return { defaultRoute, dnsBlocked, isolated: defaultRoute === false && dnsBlocked === true };
}

function preflight(argv, probes) {
    const kind = classifyCommand(argv);
    const dangerous = kind === 'boot' || kind === 'register';
    const reasons = [];
    if (dangerous && !probes.isolated) {
        reasons.push(`comando ${kind} exige namespace de rede sem egress (detectado: rota default=${probes.defaultRoute}, dnsBlocked=${probes.dnsBlocked})`);
    }
    if (kind === 'unknown' && !probes.isolated) {
        reasons.push('comando não classificado como offline-safe: recusado fora de isolamento (classifique em scripts/run-offline.js se for seguro)');
    }
    return { ok: reasons.length === 0, kind, dangerous, reasons };
}

async function main() {
    const args = process.argv.slice(2);
    const tIdx = args.indexOf('--timeout-ms');
    const timeoutMs = tIdx >= 0 ? Number(args[tIdx + 1]) : 0;
    const sep = args.indexOf('--');
    if (sep < 0 || sep === args.length - 1) {
        console.error('Uso: node scripts/run-offline.js [--timeout-ms N] -- <comando...>');
        process.exitCode = 2;
        return;
    }
    const command = args.slice(sep + 1);
    const probes = await probeNetwork();
    const verdict = preflight(command, probes);
    const { env, removed } = sanitizeEnv();
    console.error(`[run-offline] classe=${verdict.kind} isolado=${probes.isolated} rotaDefault=${probes.defaultRoute} dnsBlocked=${probes.dnsBlocked} credenciais-removidas=${removed.length ? removed.join(',') : 'nenhuma'}`);
    if (!verdict.ok) {
        console.error(`SB-ISO-001 — Execução recusada pelo isolamento obrigatório: ${verdict.reasons.join('; ')}. Rode dentro de uma rede sem egress (ex.: container --network none) para ensaios de boot/registro.`);
        process.exitCode = 1;
        return;
    }
    const [cmd, ...cmdArgs] = command;
    const child = spawn(cmd, cmdArgs, { env, stdio: 'inherit', detached: true });
    // SIGINT/SIGTERM no runner são repassados ao grupo do filho — sem handler,
    // o filho detached sobreviveria órfão ao Ctrl+C do operador.
    const forward = () => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* grupo já saiu */ } };
    process.once('SIGINT', forward);
    process.once('SIGTERM', forward);
    let timedOut = false;
    let timer = null;
    let killTimer = null;
    if (timeoutMs > 0) {
        timer = setTimeout(() => {
            timedOut = true;
            try { process.kill(-child.pid, 'SIGTERM'); } catch { /* grupo já saiu */ }
            killTimer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* ok */ } }, 5000);
            killTimer.unref?.();
        }, timeoutMs);
        timer.unref?.();
    }
    const code = await new Promise(resolve => {
        child.on('error', () => resolve(127));
        child.on('close', c => resolve(c ?? 1));
    });
    if (timer) clearTimeout(timer);
    if (killTimer) clearTimeout(killTimer);
    if (timedOut) console.error('[run-offline] timeout do ensaio aplicado (grupo encerrado).');
    process.exitCode = code;
}

if (require.main === module) {
    main().catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { sanitizeEnv, classifyCommand, probeNetwork, preflight, hasDefaultRoute, hasDefaultRoute6, SECRET_KEYS };
