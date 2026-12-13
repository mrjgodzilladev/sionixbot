// Benchmarks proporcionais GOV-017A §30: planejamento de exclusão,
// aplicação sintética e planejamento de retenção sobre fixtures sintéticas
// (pequena/média/grande). Uso: node scripts/benchmark-privacy.js
// Somente leitura/escrita em diretórios temporários próprios; sem rede.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createStore } = require('../dist/core/store');
const { buildExecutorPlan, applyExecutorPlan } = require('../dist/core/privacy-executor');
const { buildRetentionPlan } = require('../dist/core/retention-plan');

const GA = '100000000000000101';
const U = '100000000000000201';
const M = '100000000000000203';
const NOW = Date.UTC(2026, 11, 13);

function fixture(rows) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sionixbot-bench-priv-'));
    const file = path.join(dir, 'sionix.db');
    const db = createStore(file);
    const insWarn = db.raw.prepare('INSERT INTO warns (guild_id,user_id,moderator_id,reason,created_at) VALUES (?,?,?,?,?)');
    const insJob = db.raw.prepare('INSERT INTO jobs (id,guild_id,kind,payload,status,due_at,attempts,lease_until,outcome) VALUES (?,?,?,?,?,?,?,?,?)');
    db.raw.exec('BEGIN');
    for (let i = 0; i < rows; i++) {
        insWarn.run(GA, U, M, 'motivo sintetico de benchmark', NOW - i * 1000);
        if (i % 2 === 0) insJob.run(`job-${i}`, GA, 'reminder', JSON.stringify({ userId: U, message: 'sintetico' }), 'done', NOW - i * 1000, 1, null, 'confirmed');
    }
    db.raw.exec('COMMIT');
    db.raw.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.raw.close();
    return { dir, file };
}

function stats(samples) {
    const sorted = [...samples].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    return { medianMs: +med.toFixed(2), minMs: +sorted[0].toFixed(2), maxMs: +sorted.at(-1).toFixed(2), reps: samples.length };
}

function timeIt(fn, reps) {
    const samples = [];
    let last;
    for (let i = 0; i < reps; i++) {
        const t0 = process.hrtime.bigint();
        last = fn();
        samples.push(Number(process.hrtime.bigint() - t0) / 1e6);
    }
    return { ...stats(samples), last };
}

function runSize(label, rows) {
    console.log(`\n== ${label} (${rows} warns do titular + ${Math.ceil(rows / 2)} jobs terminais) ==`);
    const f1 = fixture(rows);
    try {
        const retBench = timeIt(() => buildRetentionPlan(f1.file, { now: NOW }), 5);
        const planBench = timeIt(() => buildExecutorPlan(f1.file, { guildId: GA, userId: U }), 5);
        console.log(`plan:            mediana ${planBench.medianMs} ms (min ${planBench.minMs}, max ${planBench.maxMs}, ${planBench.reps} reps)`);
        const jobsCat = retBench.last.categories.find(c => c.id === 'jobs.terminal');
        console.log(`retention-plan:  mediana ${retBench.medianMs} ms (min ${retBench.minMs}, max ${retBench.maxMs}) elegíveis=${jobsCat.potentiallyEligible}/${jobsCat.total}`);
        console.log(`memoria processo rssMB=${(process.memoryUsage().rss / 1048576).toFixed(1)} heapMB=${(process.memoryUsage().heapUsed / 1048576).toFixed(1)}`);
    } finally { fs.rmSync(f1.dir, { recursive: true, force: true }); }
    // aplicação: fixture nova por rep (3 reps)
    const samples = [];
    for (let i = 0; i < 3; i++) {
        const f = fixture(rows);
        try {
            const plan = buildExecutorPlan(f.file, { guildId: GA, userId: U });
            const t0 = process.hrtime.bigint();
            const receipt = applyExecutorPlan(f.file, plan, { confirmHash: plan.stateHash });
            samples.push(Number(process.hrtime.bigint() - t0) / 1e6);
            if (receipt.status !== 'COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING') throw new Error(`status inesperado: ${receipt.status}`);
        } finally { fs.rmSync(f.dir, { recursive: true, force: true }); }
    }
    const applyBench = stats(samples);
    console.log(`apply (sintético): mediana ${applyBench.medianMs} ms (min ${applyBench.minMs}, max ${applyBench.maxMs}, ${applyBench.reps} reps)`);
}

runSize('pequena', 200);
runSize('media', 20000);
runSize('grande', 100000);
console.log('\nNota: fixtures sintéticas locais; tempos não são metas nem previsão de latência em produção.');
