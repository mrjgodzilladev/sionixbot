// Entrypoint do QA Engine: preflight obrigatório antes de qualquer execução.
// Uso: node scripts/qa-engine-run.js [caminho-do-relatório]
// Modo real (QA_MODE=real) só gera o plano NOT_RUN — nenhum executor
// autenticado existe; sem autorização explícita o processo recusa (exit 2).
// O preflight roda ANTES de importar o produto (que carrega .env via dotenv).
const { evaluatePreflight } = require('../qa-engine/preflight');

async function main() {
    const preflight = evaluatePreflight(process.env);
    if (!preflight.ok) {
        console.error(`Preflight recusou: ${preflight.issues.join('; ')}`);
        process.exitCode = 2;
        return;
    }
    // O preflight já passou; neutralizar qualquer token herdado do ambiente
    // antes de importar o produto (config.js carrega .env via dotenv, que
    // NÃO sobrescreve variáveis já definidas — '' bloqueia a repopulação).
    process.env.DISCORD_TOKEN = '';
    process.env.STUDIO_CLIENT_SECRET = '';
    const { allIntScenarios, createScenarioContext } = require('../qa-engine/scenarios');
    const { runScenarios, writeReport } = require('../qa-engine/runner');
    const ctx = createScenarioContext();
    try {
        const report = await runScenarios(allIntScenarios(), ctx);
        const file = writeReport(report, process.argv[2] || 'artifacts/qa-engine-report.json');
        console.log(JSON.stringify({ counts: report.counts, report: file }));
        if (report.counts.FAIL) process.exitCode = 1;
    } finally {
        ctx.store.raw.close();
    }
}

main().catch(error => {
    let redact = (s) => String(s).replace(/Bot\s+\S+/g, '[REDACTED]').replace(/[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{20,}/g, '[REDACTED]');
    try { redact = require('../dist/core/redact').redact; } catch { /* fallback inline acima */ }
    console.error(redact(error.message));
    process.exitCode = 1;
});
