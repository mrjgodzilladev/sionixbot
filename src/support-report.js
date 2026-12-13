// SionixBot Support Report — relatório de diagnóstico seguro e revisável
// (GOV-014 Etapa J). Coleta por LISTA POSITIVA de campos: nunca lê conteúdo
// do .env além de presença/formatos, nunca abre o banco (apenas stat),
// nunca lê mensagens/tickets/logs. Roda o Doctor (--json) como subprocesso
// e minimiza o resultado. Nada é enviado a lugar algum.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { parseDotEnv } = require('./doctor');
const { supportedRuntime } = require('./core/runtime-policy');
const { probeInstanceLock, lockDbPath } = require('./core/instance-lock');
const { statDbFile } = require('./core/data-dir');
const { redact } = require('./core/redact');

const MAX_REPORT_BYTES = 64 * 1024;

function effectiveEnv(root) {
    let fileEnv = {};
    try {
        const envPath = path.join(root, '.env');
        if (fs.existsSync(envPath) && fs.statSync(envPath).size <= 1024 * 1024) {
            fileEnv = parseDotEnv(fs.readFileSync(envPath, 'utf8'));
        }
    } catch { /* presença é verificada pelo Doctor; aqui só flags */ }
    return { ...fileEnv, ...process.env };
}

function minimize(value, root) {
    const home = os.homedir();
    const walk = (v) => {
        if (typeof v === 'string') {
            let s = v;
            if (root) s = s.split(root).join('<instalação>');
            if (home) s = s.split(home).join('~');
            return redact(s);
        }
        if (Array.isArray(v)) return v.map(walk);
        if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, val]) => [k, walk(val)]));
        return v;
    };
    return walk(value);
}

function runDoctorJson(root) {
    const doctorPath = path.join(__dirname, 'doctor.js');
    const res = spawnSync(process.execPath, [doctorPath, root, '--json'], { encoding: 'utf8', timeout: 30000 });
    try {
        return { parsed: JSON.parse(res.stdout), exitCode: res.status };
    } catch {
        return { parsed: null, exitCode: typeof res.status === 'number' ? res.status : 1 };
    }
}

function backupSummary(root) {
    const dir = path.join(root, 'backups');
    let names = [];
    try { names = fs.readdirSync(dir).filter(f => f.endsWith('.db')); } catch { return { knownCount: 0, newestAge: 'none' }; }
    if (!names.length) return { knownCount: 0, newestAge: 'none' };
    let newest = 0;
    for (const n of names) { try { newest = Math.max(newest, fs.statSync(path.join(dir, n)).mtimeMs); } catch { /* some */ } }
    const ageDays = (Date.now() - newest) / 86400000;
    const newestAge = ageDays < 1 ? '<1d' : ageDays < 7 ? '1-7d' : ageDays < 30 ? '7-30d' : '>30d';
    return { knownCount: names.length, newestAge };
}

function buildReport(root) {
    const env = effectiveEnv(root);
    const doctor = runDoctorJson(root);
    const resolvedDataHint = env.DATA_DIR ? path.resolve(root, env.DATA_DIR) : path.join(root, 'data');
    const dbStat = statDbFile(path.join(resolvedDataHint, 'sionix.db'));
    let lockState = 'absent';
    try {
        if (fs.existsSync(lockDbPath(resolvedDataHint))) lockState = probeInstanceLock(resolvedDataHint);
    } catch { lockState = 'unknown'; }
    const report = {
        tool: 'sionixbot-support-report',
        generatedOn: new Date().toISOString().slice(0, 10),
        version: doctor.parsed?.version ?? null,
        runtime: {
            node: process.version,
            supported: supportedRuntime(process.version),
            platform: `${os.platform()} ${os.arch()}`,
        },
        doctor: doctor.parsed
            ? {
                exitCode: doctor.exitCode,
                summary: doctor.parsed.summary,
                checks: doctor.parsed.checks.map(c => ({ id: c.id, name: c.name, status: c.status })),
            }
            : { exitCode: doctor.exitCode, summary: null, checks: [] },
        modules: {
            prefixCommands: env.ENABLE_PREFIX === '1',
            greetings: env.ENABLE_GREETINGS === '1',
            studio: env.ENABLE_STUDIO === '1',
        },
        storage: {
            databasePresent: dbStat.exists,
            databaseBytes: dbStat.exists ? dbStat.size : null,
            walPresent: statDbFile(path.join(resolvedDataHint, 'sionix.db-wal')).exists,
            lockState,
        },
        backups: backupSummary(root),
        credentials: {
            tokenPresent: Boolean(env.DISCORD_TOKEN && env.DISCORD_TOKEN !== 'cole_seu_token_aqui'),
            valuesCollected: false,
        },
        limits: [
            'Relatório gerado localmente; nada foi enviado.',
            'Conteúdo de tickets, mensagens e motivos de moderação nunca é coletado.',
            'A exclusão individual de dados não é executada por esta ferramenta.',
        ],
    };
    return minimize(report, root);
}

function main() {
    const args = process.argv.slice(2);
    const json = args.includes('--json');
    const outIdx = args.indexOf('--out');
    const outFile = outIdx >= 0 ? args[outIdx + 1] : null;
    if (outIdx >= 0 && !outFile) {
        console.error('SB-SUPPORT-001 — --out precisa de um caminho de arquivo. Nada foi gravado.');
        process.exitCode = 1;
        return;
    }
    const rootArg = args.find((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));
    const root = rootArg ? path.resolve(rootArg) : path.join(__dirname, '..');
    const report = buildReport(root);
    const rendered = JSON.stringify(report, null, 2) + '\n';
    if (Buffer.byteLength(rendered) > MAX_REPORT_BYTES) {
        console.error('SB-SUPPORT-001 — Relatório excedeu o limite de tamanho e não foi gravado.');
        process.exitCode = 1;
        return;
    }
    if (outFile) {
        const dest = path.resolve(outFile);
        try {
            const existing = fs.lstatSync(dest);
            if (existing.isSymbolicLink()) throw new Error('symlink');
            throw new Error('exists');
        } catch (error) {
            if (error.code !== 'ENOENT') {
                console.error(error.message === 'symlink'
                    ? 'SB-SUPPORT-001 — O destino é um link simbólico; recuso gravar através dele. Escolha um arquivo novo.'
                    : 'SB-SUPPORT-001 — O arquivo de destino já existe; recuso sobrescrever. Escolha outro nome.');
                process.exitCode = 1;
                return;
            }
        }
        let createdByUs = false;
        try {
            const fd = fs.openSync(dest, 'wx', 0o600);
            createdByUs = true;
            try { fs.writeSync(fd, rendered); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
        } catch (error) {
            // Limpeza só do parcial cuja criação por ESTA operação foi provada
            // (abriu com 'wx' após lstat ENOENT); nunca tocar arquivo alheio.
            if (createdByUs) { try { fs.unlinkSync(dest); } catch { /* parcial pode restar */ } }
            console.error(`SB-SUPPORT-001 — Não foi possível gravar o relatório: ${error.message}`);
            process.exitCode = 1;
            return;
        }
        console.log(`Relatório gravado em ${dest} (revise antes de compartilhar). Nada foi enviado.`);
        return;
    }
    if (json) {
        console.log(rendered);
        return;
    }
    console.log('SionixBot Support Report');
    console.log('');
    console.log(`Versão: ${report.version ?? 'desconhecida'}`);
    console.log(`Runtime: ${report.runtime.node} (${report.runtime.supported ? 'compatível' : 'FORA DA FAIXA SUPORTADA'})`);
    console.log(`Doctor: exit ${report.doctor.exitCode}` + (report.doctor.summary ? ` — OK ${report.doctor.summary.OK || 0}, AVISO ${report.doctor.summary.AVISO || 0}, ERRO ${report.doctor.summary.ERRO || 0}, BLOQUEADO ${report.doctor.summary.BLOQUEADO || 0}` : ' — sem saída estruturada'));
    console.log(`Banco: ${report.storage.databasePresent ? `presente (${report.storage.databaseBytes} bytes)` : 'não localizado no caminho configurado'}`);
    console.log(`Exclusividade: ${report.storage.lockState === 'held' ? 'instância ativa (SB-LOCK-001)' : report.storage.lockState === 'free' ? 'livre no momento da leitura' : 'sem arquivo de lock'}`);
    console.log(`Credenciais: token ${report.credentials.tokenPresent ? 'presente' : 'ausente'} (valores nunca coletados)`);
    console.log('');
    console.log('Nenhum relatório foi enviado. Revise as informações antes de compartilhá-las.');
}

if (require.main === module) main();

module.exports = { buildReport, minimize };
