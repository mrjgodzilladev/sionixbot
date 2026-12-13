// CLI administrativa do Privacy Executor (GOV-017A) — offline, sob demanda.
// Subcomandos: plan | apply. Nenhuma outra superfície (bot/Studio/Discord)
// importa este módulo; não há ativação por ambiente nem opção --force.
//
//   node dist/privacy-executor.js plan  --db <banco> --guild <id> --user <id> [--out plano.json]
//   node dist/privacy-executor.js apply --db <banco> --guild <id> --user <id>
//            --plan <plano.json> --confirm <stateHash integral> [--receipt recibo.json]
//
// A aplicação deriva as operações de lógica interna validada: adulterar o
// plano (campos, contagens, categorias) é recusado ou ignorado com segurança;
// textos do plano nunca viram SQL. O recibo é minimizado (sem conteúdo).
const fs = require('node:fs');
const path = require('node:path');
const { assertSupportedRuntime } = require('./core/runtime-policy');
const { buildExecutorPlan, applyExecutorPlan } = require('./core/privacy-executor');

function argValue(args, flag) {
    const i = args.indexOf(flag);
    return i >= 0 && args[i + 1] && !String(args[i + 1]).startsWith('--') ? args[i + 1] : null;
}

function writeWx(file, content, what) {
    const dest = path.resolve(file);
    fs.writeFileSync(dest, content, { flag: 'wx', mode: 0o600 });
    return dest;
}

function main() {
    assertSupportedRuntime();
    const args = process.argv.slice(2);
    const command = args[0];
    if (args.includes('--force')) {
        console.error('SB-PRIVACY-003 — Não existe --force nesta ferramenta: invariantes não são contornáveis. Nada foi alterado.');
        process.exitCode = 1;
        return;
    }
    if (command !== 'plan' && command !== 'apply') {
        console.error('Uso: node dist/privacy-executor.js plan|apply --db <banco> --guild <id> --user <id> [...]');
        console.error('  plan:  somente leitura lógica (grava plano vinculado ao estado com --out).');
        console.error('  apply: exige --plan <arquivo> e --confirm <stateHash integral do plano>.');
        process.exitCode = 1;
        return;
    }
    const dbPath = argValue(args, '--db');
    const guildId = argValue(args, '--guild');
    const userId = argValue(args, '--user');
    if (!dbPath || !guildId || !userId) {
        console.error('SB-PRIVACY-002 — Informe --db, --guild e --user explícitos (sem padrão global implícito). Nada foi alterado.');
        process.exitCode = 1;
        return;
    }
    const outboxPath = argValue(args, '--outbox') || undefined;
    if (command === 'plan') {
        const plan = buildExecutorPlan(path.resolve(dbPath), { guildId, userId, outboxPath });
        const rendered = JSON.stringify(plan, null, 2) + '\n';
        const out = argValue(args, '--out');
        if (out) {
            try {
                const dest = writeWx(out, rendered);
                console.log(`Plano gravado em ${dest} (planejamento; nada foi excluído).`);
                console.log(`Para aplicar após revisão deliberada: confirme com --confirm ${plan.stateHash}`);
            } catch (error) {
                console.error(`SB-PRIVACY-002 — Não foi possível gravar o plano (destino existe ou sem permissão): ${error.message}`);
                process.exitCode = 1;
            }
            return;
        }
        console.log(rendered);
        return;
    }
    // apply
    const planFile = argValue(args, '--plan');
    const confirmHash = argValue(args, '--confirm');
    if (!planFile || !confirmHash) {
        console.error('SB-PRIVACY-004 — A aplicação exige --plan <arquivo> e --confirm <stateHash integral>. Nada foi alterado.');
        process.exitCode = 1;
        return;
    }
    let plan;
    try {
        plan = JSON.parse(fs.readFileSync(path.resolve(planFile), 'utf8'));
    } catch {
        console.error('SB-PRIVACY-003 — Plano ilegível ou ausente. Nada foi alterado.');
        process.exitCode = 1;
        return;
    }
    if (plan.scope?.guildId !== guildId || plan.scope?.userId !== userId) {
        console.error('SB-PRIVACY-003 — Escopo do plano diverge de --guild/--user informados. Nada foi alterado.');
        process.exitCode = 1;
        return;
    }
    const receipt = applyExecutorPlan(path.resolve(dbPath), plan, { confirmHash, outboxPath });
    const rendered = JSON.stringify(receipt, null, 2) + '\n';
    const receiptFile = argValue(args, '--receipt');
    if (receiptFile) {
        try {
            const dest = writeWx(receiptFile, rendered);
            console.log(`Recibo gravado em ${dest} (minimizado; proteja-o como registro administrativo).`);
        } catch (error) {
            console.error(`SB-PRIVACY-002 — Recibo não gravado (destino existe ou sem permissão): ${error.message}`);
            console.log(rendered);
            process.exitCode = 1;
            return;
        }
    } else {
        console.log(rendered);
    }
    if (receipt.status === 'BLOCKED' || receipt.status === 'FAILED_ROLLED_BACK') process.exitCode = 1;
}

try {
    main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
