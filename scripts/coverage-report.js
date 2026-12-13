// Relatório de cobertura a partir de NODE_V8_COVERAGE (sem dependências novas).
// Uso: NODE_V8_COVERAGE=<dir> npm test && node scripts/coverage-report.js <dir>
//
// O formato cru do V8 expõe funções e intervalos de offsets com contagens;
// linhas são derivadas mapeando offsets para o texto do arquivo em dist/
// (não há source maps configurados — cobertura de .ts é medida no JS gerado).
// Branches NÃO são produzidos por esta ferramenta.
const fs = require('node:fs');
const path = require('node:path');

const dir = process.argv[2] || process.env.COVERAGE_DIR;
if (!dir) throw new Error('Uso: node scripts/coverage-report.js <dir-coverage>');
const root = joinRoot();
function joinRoot() { return path.join(__dirname, '..'); }

const files = new Map();
for (const name of fs.readdirSync(dir).filter(n => n.endsWith('.json'))) {
    let parsed;
    try { parsed = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')); } catch { continue; }
    for (const entry of parsed.result || []) {
        if (!entry.url?.startsWith('file://')) continue;
        const filePath = decodeURIComponent(new URL(entry.url).pathname);
        const rel = path.relative(root, filePath);
        if (!rel.startsWith('dist/') || !rel.endsWith('.js')) continue;
        const prev = files.get(rel) || [];
        prev.push(entry);
        files.set(rel, prev);
    }
}

function lineStarts(text) {
    const starts = [0];
    for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
    return starts;
}
function lineOf(starts, offset) {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (starts[mid] <= offset) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
}

const rows = [];
let aggLinesCovered = 0;
let aggLinesTotal = 0;
let aggFnsCovered = 0;
let aggFnsTotal = 0;
for (const [rel, entries] of [...files.entries()].sort()) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    const starts = lineStarts(text);
    const totalLines = starts.length;
    const covered = new Set();
    // Dedupe entre snapshots de processos (filhos de teste): a mesma função
    // aparece em vários arquivos de cobertura; contar por entrada inflava o
    // denominador (ex.: 796 "funções" p/ ~500 reais). Chave = nome+offset.
    const fnMap = new Map();
    const allRanges = [];
    for (const entry of entries) {
        for (const fn of entry.functions || []) {
            if (!fn.ranges?.length) continue;
            const key = `${fn.functionName}@${fn.ranges[0].startOffset}`;
            const hit = fn.ranges.some(r => r.count > 0);
            fnMap.set(key, (fnMap.get(key) || false) || hit);
            for (const range of fn.ranges) allRanges.push(range);
        }
    }
    const fnsTotal = fnMap.size;
    const fnsCovered = [...fnMap.values()].filter(Boolean).length;
    // Linha coberta se o MENOR span que a contém tiver count > 0 em ALGUM
    // snapshot (ranges externos sempre executam e inflariam o resto; entre
    // snapshots do mesmo span vale o MÁXIMO — subprocessos de teste contam).
    for (let line = 0; line < starts.length; line++) {
        const offset = starts[line];
        let bestSize = Infinity;
        let bestCount = 0;
        for (const range of allRanges) {
            if (offset >= range.startOffset && offset < range.endOffset) {
                const size = range.endOffset - range.startOffset;
                if (size < bestSize) { bestSize = size; bestCount = range.count; }
                else if (size === bestSize && range.count > bestCount) bestCount = range.count;
            }
        }
        if (bestCount > 0) covered.add(line + 1);
    }
    aggLinesCovered += covered.size;
    aggLinesTotal += totalLines;
    aggFnsCovered += fnsCovered;
    aggFnsTotal += fnsTotal;
    rows.push({
        file: rel,
        lines: totalLines ? +(100 * covered.size / totalLines).toFixed(1) : 100,
        coveredLines: covered.size,
        totalLines,
        functions: fnsTotal ? +(100 * fnsCovered / fnsTotal).toFixed(1) : 100,
        fnsCovered,
        fnsTotal,
    });
}

console.log(`| Arquivo | Linhas | Funções |`);
console.log(`| --- | --- | --- |`);
for (const r of rows) console.log(`| ${r.file} | ${r.lines}% (${r.coveredLines}/${r.totalLines}) | ${r.functions}% (${r.fnsCovered}/${r.fnsTotal}) |`);
console.log(`| **Total (dist)** | **${(100 * aggLinesCovered / aggLinesTotal).toFixed(1)}% (${aggLinesCovered}/${aggLinesTotal})** | **${(100 * aggFnsCovered / aggFnsTotal).toFixed(1)}% (${aggFnsCovered}/${aggFnsTotal})** |`);
console.log('');
console.log('Branches: não produzidos pela cobertura V8 crua do Node (limitação registrada).');
