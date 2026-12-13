// Benchmarks Fase 2 (sintéticos, bancos temporários): cargas progressivas de
// escrita/leitura SQLite, jobs, outbox (caminho feliz e append+fsync),
// backup/restore e diagnóstico de capacidade. Saída: JSON único.
const { performance } = require('node:perf_hooks');
const { mkdtempSync, rmSync, statSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createStore, capacityReport } = require('../dist/core/store');
const { recordModerationAudit } = require('../dist/core/moderation-audit');
const { copyDatabase, restoreDatabase } = require('../dist/core/sqlite-backup');

function stats(samples) {
    const sorted = [...samples].sort((a, b) => a - b);
    const pick = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
    return {
        n: sorted.length,
        totalMs: +sorted.reduce((s, v) => s + v, 0).toFixed(2),
        p50Ms: +pick(0.5).toFixed(3),
        p95Ms: +pick(0.95).toFixed(3),
        p99Ms: +pick(0.99).toFixed(3),
        maxMs: +sorted[sorted.length - 1].toFixed(3),
    };
}

async function timed(fn) {
    const start = performance.now();
    const result = await fn();
    return { ms: performance.now() - start, result };
}

async function runLoad(size) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-bench2-'));
    const db = createStore(join(dir, 'load.db'));
    try {
        // Event-loop lag durante a escrita em lote.
        const lags = [];
        let expected = Date.now() + 5;
        const lagTimer = setInterval(() => {
            const now = Date.now();
            lags.push(now - expected);
            expected = now + 5;
        }, 5);
        lagTimer.unref();

        const writeSamples = [];
        const t0 = performance.now();
        for (let i = 0; i < size; i++) {
            const s = performance.now();
            db.addWarn('guild-bench', `user-${i}`, 'mod-bench', 'motivo sintético de benchmark');
            writeSamples.push(performance.now() - s);
        }
        const writeBatchMs = performance.now() - t0;
        clearInterval(lagTimer);

        const readSamples = [];
        for (let i = 0; i < Math.min(size, 500); i++) {
            const s = performance.now();
            db.getWarns('guild-bench', `user-${i}`);
            readSamples.push(performance.now() - s);
        }

        const ticketSamples = [];
        const ticketCount = Math.floor(size / 10);
        for (let i = 0; i < ticketCount; i++) {
            const s = performance.now();
            db.createTicket('guild-bench', `chan-${i}`, `tuser-${i}`, 'Suporte');
            ticketSamples.push(performance.now() - s);
        }

        const jobSamples = [];
        const jobCount = Math.min(size, 1000);
        for (let i = 0; i < jobCount; i++) db.enqueueJob(`job-${i}`, 'guild-bench', 'reminder', {}, 1);
        for (let i = 0; i < jobCount; i++) {
            const s = performance.now();
            const job = db.claimJob(10, 1000);
            if (job) db.settleJob(job.id, job.attempts, 'done', job.due_at, 'confirmed');
            jobSamples.push(performance.now() - s);
        }

        const capacitySamples = [];
        for (let i = 0; i < 50; i++) {
            const s = performance.now();
            capacityReport(db.raw);
            capacitySamples.push(performance.now() - s);
        }

        const backupPath = join(dir, 'backup.db');
        const backup = await timed(() => copyDatabase(db.raw, backupPath));
        const restore = await timed(() => restoreDatabase(backupPath, join(dir, 'restored.db')));
        const walPath = join(dir, 'load.db-wal');
        const capacity = capacityReport(db.raw);
        const memory = process.memoryUsage();
        return {
            size,
            warnWrite: stats(writeSamples),
            warnWriteBatchMs: +writeBatchMs.toFixed(2),
            warnRead: stats(readSamples),
            ticketCreate: ticketCount ? stats(ticketSamples) : null,
            jobClaimSettle: stats(jobSamples),
            capacityReport: stats(capacitySamples),
            backupMs: +backup.ms.toFixed(2),
            restoreMs: +restore.ms.toFixed(2),
            dbBytes: capacity.bytes,
            walBytes: existsSync(walPath) ? statSync(walPath).size : 0,
            totalRows: capacity.totalRows,
            eventLoopLagMs: { max: Math.max(0, ...lags), samples: lags.length },
            rss: memory.rss,
            heapUsed: memory.heapUsed,
        };
    } finally {
        db.raw.close();
        rmSync(dir, { recursive: true, force: true });
    }
}

async function runOutbox() {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-bench2-ob-'));
    const db = createStore(':memory:');
    try {
        const happy = [];
        for (let i = 0; i < 1000; i++) {
            const s = performance.now();
            recordModerationAudit(db, { guildId: 'g', moderatorId: 'm', targetId: `t-${i}`, action: 'warn', reason: 'sintético' }, join(dir, 'unused.jsonl'));
            happy.push(performance.now() - s);
        }
        const failing = { registrarAcao: () => { throw new Error('synthetic'); } };
        const appendSamples = [];
        for (let i = 0; i < 100; i++) {
            const s = performance.now();
            recordModerationAudit(failing, { guildId: 'g', moderatorId: 'm', targetId: `t-${i}`, action: 'warn', reason: 'sintético' }, join(dir, 'outbox.jsonl'));
            appendSamples.push(performance.now() - s);
        }
        return {
            sqliteRecord: stats(happy),
            outboxAppendFsync: stats(appendSamples),
        };
    } finally {
        db.raw.close();
        rmSync(dir, { recursive: true, force: true });
    }
}

async function main() {
    const startupSamples = [];
    for (let i = 0; i < 20; i++) {
        const s = performance.now();
        createStore(':memory:').raw.close();
        startupSamples.push(performance.now() - s);
    }
    const loads = [];
    for (const size of [100, 500, 1000, 5000]) loads.push(await runLoad(size));
    console.log(JSON.stringify({
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        cpus: require('node:os').cpus().length,
        startupInMemory: stats(startupSamples),
        loads,
        outbox: await runOutbox(),
    }, null, 2));
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
