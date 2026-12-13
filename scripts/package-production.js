// Gera o pacote de PRODUÇÃO local (GOV-013 Etapa G): código compilado +
// assets + ferramentas operacionais, SEM devDependencies e sem dados.
// Uso (dev): node scripts/package-production.js
// Saída: artifacts/sionixbot-production.tar.gz (+ .sha256) e staging em
// artifacts/prod-staging/. Artefato LOCAL experimental — a distribuição
// oficial será regenerada da árvore aprovada/versionada (ver PACKAGE_INFO).
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const ART = path.join(ROOT, 'artifacts');
const STAGING = path.join(ART, 'prod-staging');
// Nome do artefato parametrizável para não sobrescrever pacotes versionados
// anteriores (BAIXA-F1/GOV-017A): SIONIX_PROD_TAR_NAME=<nome>.tar.gz
const TAR_NAME = (() => {
    const name = process.env.SIONIX_PROD_TAR_NAME || 'sionixbot-production.tar.gz';
    if (!/^[^/\\]+\.tar\.gz$/.test(name)) throw new Error(`SIONIX_PROD_TAR_NAME inválido: ${name}`);
    return name;
})();
const TAR = path.join(ART, TAR_NAME);

function run(cmd, args, opts = {}) {
    const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', ...opts });
    if (r.status !== 0) throw new Error(`Falhou: ${cmd} ${args.join(' ')} (exit ${r.status})\n${(r.stderr || r.stdout || '').slice(-2000)}`);
    return r.stdout || '';
}
const sha256File = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function walk(dir, base = dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        const full = path.join(dir, entry.name);
        if (entry.isSymbolicLink()) throw new Error(`Builder abortado: symlink não permitido no payload: ${path.relative(base, full)}`);
        if (entry.isDirectory()) walk(full, base, out);
        else if (entry.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
        else throw new Error(`Builder abortado: tipo de arquivo não suportado no payload: ${path.relative(base, full)}`);
    }
    return out;
}

function assertNoSecrets(files) {
    const bad = files.filter(f => /(^|\/)\.env\.(?!example$)/.test(f) || /(^|\/)\.env$/.test(f)
        || /\.db(-wal|-shm|-journal)?$/.test(f) || f.endsWith('audit-outbox.jsonl')
        || f.startsWith('data/') || /(^|\/)config\.json$/.test(f));
    if (bad.length) throw new Error(`Builder abortado: arquivos sensíveis na allowlist: ${bad.join(', ')}`);
}

function main() {
    run('npm', ['run', 'build']);
    if (!fs.existsSync(path.join(ROOT, 'dist', 'index.js'))) throw new Error('dist/index.js ausente após o build.');

    rmrf(STAGING);
    fs.mkdirSync(STAGING, { recursive: true });

    // --- payload por allowlist ---
    const copy = (rel) => {
        const src = path.join(ROOT, rel);
        if (!fs.existsSync(src)) throw new Error(`Item obrigatório ausente para o pacote: ${rel}`);
        fs.cpSync(src, path.join(STAGING, rel), { recursive: true });
    };
    copy('dist');
    copy('web');
    for (const f of ['package-lock.json', '.env.example', 'config.example.json', 'LICENSE', 'README.md', 'MIGRATION_GUIDE.md', 'CONTRIBUTING.md', 'SECURITY.md', 'CHANGELOG.md', 'LEIA-ME.txt']) copy(f);
    // GOV-018: guias de entrada e exemplo público referenciados pelo README embarcado.
    for (const f of ['docs/QUICKSTART.md', 'docs/INSTALL.md', 'docs/HOSTING.md', 'docs/CONFIGURATION.md', 'docs/COMMANDS.md', 'docs/DEVELOPMENT.md', 'docs/ARCHITECTURE.md', 'docs/TROUBLESHOOTING.md', 'docs/UPDATING.md', 'docs/BACKUP-RESTORE.md']) copy(f);
    copy('examples');
    for (const f of ['docs/migracao.md', 'docs/permissoes.md', 'docs/configuracao.md', 'docs/privacidade.md', 'docs/retencao.md', 'docs/dashboard.md', 'docs/autenticacao.md', 'docs/arquitetura.md', 'docs/validacao.md', 'docs/IMPLEMENTATION-STATUS.md', 'docs/erros-operacionais.md', 'docs/incidentes.md', 'docs/ADR-V2.md', 'docs/AUDIT-V2.md', 'docs/LEGACY-AUDIT.md', 'docs/privacidade/modelo-politica-privacidade.md', 'docs/privacidade/exclusao-administrativa.md', 'docs/privacidade/retencao-planejamento.md', 'docs/privacidade/backup-criptografado.md', 'docs/seguranca/criptografia-infraestrutura.md']) copy(f);
    if (fs.existsSync(path.join(ROOT, 'docs/hospedagem.md'))) copy('docs/hospedagem.md');
    // Knowledge Center essencial (GOV-015): guias do usuário, sem relatórios de governança.
    for (const dir of ['inicio', 'instalacao', 'configuracao', 'comandos', 'studio', 'atualizacao', 'manutencao', 'seguranca', 'privacidade', 'suporte', 'empresas', 'desenvolvimento', 'assets']) {
        copy(path.join('docs', dir));
    }
    copy('docs/README.md');

    // --- manifesto de produção: sem prestart/build (nada de TypeScript) ---
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const prodPkg = {
        name: pkg.name, version: pkg.version, description: pkg.description,
        main: 'dist/index.js', type: pkg.type || 'commonjs',
        scripts: {
            start: 'node dist/index.js',
            demo: 'node dist/web/demo.js',
            doctor: 'node dist/doctor.js',
            'support:report': 'node dist/support-report.js',
            'privacy:plan': 'node dist/privacy-plan.js',
            'privacy:executor': 'node dist/privacy-executor.js',
            'retention:plan': 'node dist/retention-plan.js',
            data: 'node dist/data-cli.js',
            'commands:register': 'node dist/register.js',
        },
        engines: pkg.engines, author: pkg.author, license: pkg.license,
        ...(pkg.repository ? { repository: pkg.repository } : {}),
        ...(pkg.bugs ? { bugs: pkg.bugs } : {}),
        dependencies: pkg.dependencies,
    };
    fs.writeFileSync(path.join(STAGING, 'package.json'), JSON.stringify(prodPkg, null, 2) + '\n');

    // --- SBOM de produção (a partir do lockfile; sem instalar nada novo) ---
    let sbomNote = 'generated';
    try {
        const json = run('npm', ['sbom', '--sbom-format=cyclonedx', '--omit=dev', '--package-lock-only']);
        const parsed = JSON.parse(json);
        fs.writeFileSync(path.join(STAGING, 'sbom.cyclonedx.json'), JSON.stringify(parsed, null, 2) + '\n');
    } catch (error) {
        sbomNote = `not-generated: ${String(error.message).split('\n')[0]}`;
    }

    // --- proveniência local (não autorreferente: hashes de ENTRADA) ---
    const head = tryGit(['rev-parse', 'HEAD']);
    const dirty = (tryGit(['status', '--porcelain']) || '').trim().length > 0;
    const info = {
        artifact: 'sionixbot-production (local experimental)',
        version: pkg.version,
        baseHead: head,
        treeDirtyAtBuild: dirty,
        builtAt: new Date().toISOString(),
        builder: 'scripts/package-production.js',
        node: process.version,
        inputs: {
            'package.json': sha256File(path.join(ROOT, 'package.json')),
            'package-lock.json': sha256File(path.join(ROOT, 'package-lock.json')),
        },
        sbom: sbomNote,
        notes: [
            dirty
                ? 'Artefato local: contém alterações não commitadas sobre baseHead; não é release.'
                : 'Artefato gerado de árvore limpa em baseHead; não é release pública.',
            'SHA256SUMS cobre os payloads listados; este PACKAGE_INFO.json não contém hashes de saída.',
            'Autenticidade: checksums comprovam correspondência com o hash publicado, não autoria (assinatura é decisão futura).',
        ],
    };
    fs.writeFileSync(path.join(STAGING, 'PACKAGE_INFO.json'), JSON.stringify(info, null, 2) + '\n');

    const payload = walk(STAGING).sort();
    assertNoSecrets(payload);

    const sums = payload.map(rel => `${sha256File(path.join(STAGING, rel))}  ${rel}`).join('\n') + '\n';
    fs.writeFileSync(path.join(STAGING, 'SHA256SUMS'), sums);

    run('tar', ['czf', TAR, '-C', STAGING, '.']);
    const tarHash = sha256File(TAR);
    fs.writeFileSync(TAR + '.sha256', `${tarHash}  ${TAR_NAME}\n`);

    const manifestOk = verifySums(STAGING);
    console.log(JSON.stringify({
        tar: `artifacts/${TAR_NAME}`, tarName: TAR_NAME,
        tarSha256: tarHash,
        tarBytes: fs.statSync(TAR).size,
        payloadFiles: payload.length,
        sumsVerified: manifestOk,
        sbom: sbomNote,
        baseHead: head, dirty,
    }, null, 2));
}

function tryGit(args) {
    try { return spawnSync('git', args, { cwd: ROOT, encoding: 'utf8' }).stdout?.trim() || null; } catch { return null; }
}
function rmrf(p) { fs.rmSync(p, { recursive: true, force: true }); }
function verifySums(dir) {
    const lines = fs.readFileSync(path.join(dir, 'SHA256SUMS'), 'utf8').trim().split('\n');
    return lines.every(line => {
        const [hash, rel] = line.split(/\s{2}/);
        return sha256File(path.join(dir, rel)) === hash;
    });
}

try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
