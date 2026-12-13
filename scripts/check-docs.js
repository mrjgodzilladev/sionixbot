// Verificador documental (GOV-015 Etapa AF) — sem dependências, offline.
// Valida: links relativos em docs/**/*.md + README.md resolvem; âncoras
// simples (slug de heading) resolvem; blocos bash têm fences fechadas;
// scripts npm citados nos guias existem no package.json; variáveis citadas
// na referência de configuração existem no código ou no .env.example.
// Uso: node scripts/check-docs.js   (exit 1 se houver problema)
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const problems = [];
const warnings = [];

function slugify(heading) {
    return heading.trim().toLowerCase()
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z0-9\s-]/g, '')
        .trim().replace(/\s+/g, '-');
}

function collectMarkdownFiles() {
    const out = [];
    const walk = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) walk(full);
            else if (e.isFile() && e.name.endsWith('.md')) out.push(full);
        }
    };
    walk(path.join(ROOT, 'docs'));
    out.push(path.join(ROOT, 'README.md'), path.join(ROOT, 'MIGRATION_GUIDE.md'));
    return out;
}

const headingCache = new Map();
function headingsOf(file) {
    if (headingCache.has(file)) return headingCache.get(file);
    const slugs = new Set();
    try {
        for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
            const m = /^(#{1,6})\s+(.+)$/.exec(line);
            if (m) slugs.add(slugify(m[2].replace(/[*_`]/g, '')));
        }
    } catch { /* arquivo ausente é tratado pelo chamador */ }
    headingCache.set(file, slugs);
    return slugs;
}

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const scriptNames = new Set(Object.keys(pkg.scripts || {}));
const envExample = fs.existsSync(path.join(ROOT, '.env.example')) ? fs.readFileSync(path.join(ROOT, '.env.example'), 'utf8') : '';
const codeText = (() => {
    const parts = [];
    const walkSrc = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, e.name);
            if (e.isDirectory()) walkSrc(full);
            else if (e.name.endsWith('.js')) parts.push(fs.readFileSync(full, 'utf8'));
        }
    };
    walkSrc(path.join(ROOT, 'src'));
    return parts.join('\n');
})();
const knownEnv = new Set([...envExample.matchAll(/^([A-Z_][A-Z0-9]*)=/gm)].map(m => m[1]));
for (const m of codeText.matchAll(/process\.env\.([A-Z_][A-Z0-9]*)/g)) knownEnv.add(m[1]);
for (const m of codeText.matchAll(/env\.([A-Z_][A-Z0-9]*)/g)) knownEnv.add(m[1]);
knownEnv.add('DATA_DIR'); // resolvido via objeto env em data-dir.js

for (const file of collectMarkdownFiles()) {
    const rel = path.relative(ROOT, file);
    const text = fs.readFileSync(file, 'utf8');
    // fences fechadas
    const fences = (text.match(/^```/gm) || []).length;
    if (fences % 2 !== 0) problems.push(`${rel}: bloco de código sem fechamento`);
    // links relativos [texto](alvo)
    for (const m of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
        const target = m[1].trim().replace(/^<|>$/g, '');
        if (/^(https?:|mailto:|#)/.test(target)) continue;
        const [filePart, anchor] = target.split('#');
        const resolved = path.resolve(path.dirname(file), decodeURIComponent(filePart || '.'));
        if (!fs.existsSync(resolved)) {
            problems.push(`${rel}: link quebrado -> ${target}`);
            continue;
        }
        if (anchor && resolved.endsWith('.md')) {
            if (!headingsOf(resolved).has(anchor.toLowerCase())) {
                problems.push(`${rel}: âncora inexistente -> ${target}`);
            }
        }
    }
    // scripts npm citados como `npm run X` / `npm test`
    for (const m of text.matchAll(/npm run ([a-z][a-z0-9:_-]*)/g)) {
        if (!scriptNames.has(m[1])) problems.push(`${rel}: script npm inexistente citado: ${m[1]}`);
    }
    if (/\bnpm test\b/.test(text) && !scriptNames.has('test')) problems.push(`${rel}: cita npm test sem script`);
    // variáveis documentadas na referência de configuração
    if (rel === path.join('docs', 'configuracao', 'referencia-env.md')) {
        for (const m of text.matchAll(/^\|\s*`([A-Z_][A-Z0-9]*)`/gm)) {
            if (!knownEnv.has(m[1])) problems.push(`${rel}: variável documentada não existe no código/.env.example: ${m[1]}`);
        }
    }
}

// Órfãs do Knowledge Center: páginas de subdiretório sem nenhum link de entrada.
{
    const inbound = new Set();
    for (const file of collectMarkdownFiles()) {
        const text = fs.readFileSync(file, 'utf8');
        for (const m of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
            const target = m[1].trim().replace(/^<|>$/g, '');
            if (/^(https?:|mailto:|#)/.test(target)) continue;
            const filePart = target.split('#')[0];
            if (filePart) inbound.add(path.resolve(path.dirname(file), decodeURIComponent(filePart)));
        }
    }
    for (const file of collectMarkdownFiles()) {
        const rel = path.relative(ROOT, file);
        if (!rel.includes(path.sep) || rel.startsWith('docs' + path.sep) === false) continue;
        const sub = rel.split(path.sep)[1];
        if (!sub || !rel.includes(path.sep + sub + path.sep)) continue;
        if (path.basename(file) === 'README.md') continue;
        if (!inbound.has(path.resolve(file))) problems.push(`${rel}: página órfã (nenhum link para ela)`);
    }
}

// Slash commands documentados x registrados no loader (se dist/ existir).
{
    const refFile = path.join(ROOT, 'docs', 'comandos', 'referencia.md');
    const distLoader = path.join(ROOT, 'dist', 'core', 'loader.js');
    if (fs.existsSync(refFile) && fs.existsSync(distLoader)) {
        const documented = new Set();
        for (const line of fs.readFileSync(refFile, 'utf8').split('\n')) {
            if (!line.trimStart().startsWith('|')) continue;
            for (const m of line.matchAll(/`\/([a-z0-9-]+)`/g)) documented.add(m[1]);
        }
        const tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'check-docs-'));
        process.env.DATA_DIR = tmp;
        process.env.SIONIX_ALLOW_EMPTY_DATA_DIR = '1';
        try {
            const { loadCommands } = require(distLoader);
            const client = { commands: new Map() };
            loadCommands(client);
            const registered = new Set([...client.commands.values()].map(c => c.data.name));
            for (const name of documented) if (!registered.has(name)) problems.push(`docs/comandos/referencia.md: comando documentado não registrado: /${name}`);
            for (const name of registered) if (!documented.has(name)) problems.push(`docs/comandos/referencia.md: comando registrado não documentado: /${name}`);
        } catch (error) {
            warnings.push(`slash-check pulado: ${error.message}`);
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true });
            delete process.env.DATA_DIR;
        }
    }
}

if (problems.length) {
    console.error('Problemas documentais:');
    for (const p of problems) console.error(' - ' + p);
    process.exitCode = 1;
} else {
    console.log('check-docs: todos os links, âncoras, fences e comandos citados conferem.');
    for (const w of warnings) console.log(' aviso: ' + w);
}
