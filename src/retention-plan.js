// CLI do Retention Planner — SOMENTE LEITURA (GOV-017A Onda 4).
// Não existe subcomando de aplicação: qualquer tentativa (apply/--apply/
// --force/--execute/--purge) é recusada com SB-RET-001. O Privacy Executor
// individual NÃO é mecanismo de expurgo em massa e não é acionado daqui.
//
//   node dist/retention-plan.js --db <banco> [--now <ISO-8601>] [--out relatorio.json]
const fs = require('node:fs');
const path = require('node:path');
const { assertSupportedRuntime } = require('./core/runtime-policy');
const { buildRetentionPlan } = require('./core/retention-plan');

function argValue(args, flag) {
    const i = args.indexOf(flag);
    return i >= 0 && args[i + 1] && !String(args[i + 1]).startsWith('--') ? args[i + 1] : null;
}

function main() {
    assertSupportedRuntime();
    const args = process.argv.slice(2);
    if (args.some(a => ['apply', '--apply', '--force', '--execute', '--purge'].includes(a))) {
        console.error('SB-RET-001 — O Retention Planner é somente leitura: nenhuma expulsão está implementada nesta ferramenta. Nada foi alterado.');
        process.exitCode = 1;
        return;
    }
    const dbPath = argValue(args, '--db');
    if (!dbPath) {
        console.error('Uso: node dist/retention-plan.js --db <caminho-do-banco> [--now <ISO-8601>] [--out relatorio.json]');
        process.exitCode = 1;
        return;
    }
    let now = Date.now();
    const nowArg = argValue(args, '--now');
    if (nowArg) {
        const parsed = Date.parse(nowArg);
        if (Number.isNaN(parsed)) {
            console.error('SB-RET-002 — --now inválido (informe uma data ISO-8601 válida). Nada foi alterado.');
            process.exitCode = 1;
            return;
        }
        now = parsed;
    }
    const plan = buildRetentionPlan(path.resolve(dbPath), {
        now,
        outboxPath: argValue(args, '--outbox') || undefined,
    });
    const rendered = JSON.stringify(plan, null, 2) + '\n';
    const out = argValue(args, '--out');
    if (out) {
        try {
            const dest = path.resolve(out);
            fs.writeFileSync(dest, rendered, { flag: 'wx', mode: 0o600 });
            console.log(`Relatório de retenção gravado em ${dest} (somente leitura; nada foi excluído).`);
        } catch (error) {
            console.error(`SB-RET-002 — Não foi possível gravar o relatório (destino existe ou sem permissão): ${error.message}`);
            process.exitCode = 1;
        }
        return;
    }
    console.log(rendered);
    if (plan.status === 'INCONCLUSIVE') process.exitCode = 2;
}

try {
    main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
