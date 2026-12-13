// CLI de planejamento de exclusão individual — DRY-RUN ONLY (GOV-014).
// Não existe subcomando de aplicação nesta distribuição: qualquer tentativa
// de ativar execução destrutiva é recusada com SB-PRIVACY-001. O motor de
// aplicação vive fora do pacote (scripts/, usado apenas por testes com
// fixtures sintéticas criadas pelo harness).
const fs = require('node:fs');
const path = require('node:path');
const { assertSupportedRuntime } = require('./core/runtime-policy');
const { buildErasurePlan } = require('./core/privacy-plan');

function argValue(args, flag) {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : null;
}

function main() {
    assertSupportedRuntime();
    const args = process.argv.slice(2);
    if (args.includes('apply') || args.includes('--apply') || args.includes('--force') || args.includes('--execute')) {
        console.error('SB-PRIVACY-001 — Este planejador é somente leitura (dry-run). A exclusão individual assistida ocorre exclusivamente pelo Privacy Executor administrativo (privacy:executor plan/apply, com plano vinculado ao estado e confirmação deliberada). Nenhum dado foi alterado.');
        process.exitCode = 1;
        return;
    }
    const dbPath = argValue(args, '--db');
    const guildId = argValue(args, '--guild');
    const userId = argValue(args, '--user');
    const out = argValue(args, '--out');
    if (!dbPath || !guildId || !userId) {
        console.error('Uso: node dist/privacy-plan.js --db <caminho-do-banco> --guild <id> --user <id> [--out plano.json]');
        console.error('Este comando somente planeja (dry-run). Para aplicar uma exclusão real é necessária deliberação própria do mantenedor.');
        process.exitCode = 1;
        return;
    }
    const plan = buildErasurePlan(path.resolve(dbPath), {
        guildId, userId,
        outboxPath: argValue(args, '--outbox') || undefined,
    });
    const rendered = JSON.stringify(plan, null, 2) + '\n';
    if (out) {
        const dest = path.resolve(out);
        try {
            fs.writeFileSync(dest, rendered, { flag: 'wx', mode: 0o600 });
        } catch (error) {
            console.error(`SB-PRIVACY-002 — Não foi possível gravar o plano (destino existe ou sem permissão): ${error.message}`);
            process.exitCode = 1;
            return;
        }
        console.log(`Plano gravado em ${dest} (dry-run; nada foi excluído).`);
        return;
    }
    console.log(rendered);
}

try {
    main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
