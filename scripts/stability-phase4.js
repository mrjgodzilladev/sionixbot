// Estabilidade Fase 4 (sintético): processa 5000 jobs pelo loop real,
// para, reinicia e processa mais 1000 — verificando vazamento de timers,
// crescimento de heap e limpeza de handles. Sem Discord real.
const { mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createStore } = require('../dist/core/store');
const { createJobRunner } = require('../dist/core/job-runner');
const { startJobLoop } = require('../dist/core/job-loop');

function activeTimers() {
    return process._getActiveHandles().filter(h => h?.constructor?.name === 'Timeout').length;
}

async function runBatch(store, prefix, count) {
    // Em rodadas de ≤400: respeita o teto de 500 pendentes/guild do produto.
    const runner = createJobRunner({
        store, now: () => 10,
        perform: async () => {},
    });
    let processed = 0;
    let remaining = count;
    while (remaining > 0) {
        const round = Math.min(400, remaining);
        for (let i = 0; i < round; i++) store.enqueueJob(`${prefix}:${count - remaining + i}`, 'guild-stability', 'reminder', {}, 1);
        let roundDone = 0;
        let complete;
        const finished = new Promise(resolve => { complete = resolve; });
        const stop = startJobLoop({
            async tick() {
                const outcome = await runner.tick();
                if (outcome && ++roundDone === round) complete(true);
                return outcome;
            },
        }, () => {});
        const deadline = setTimeout(() => complete(false), 30_000);
        const ok = await finished;
        clearTimeout(deadline);
        await stop();
        processed += roundDone;
        remaining -= round;
        if (!ok) return { ok: false, processed };
    }
    return { ok: true, processed };
}

async function main() {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-stability-'));
    const store = createStore(join(dir, 'stability.db'));
    try {
        global.gc?.();
        const baseline = { timers: activeTimers(), heap: process.memoryUsage().heapUsed, rss: process.memoryUsage().rss };
        const first = await runBatch(store, 'soak-a', 5000);
        const afterFirst = { timers: activeTimers(), heap: process.memoryUsage().heapUsed, rss: process.memoryUsage().rss };
        const second = await runBatch(store, 'soak-b', 1000);
        global.gc?.();
        const afterSecond = { timers: activeTimers(), heap: process.memoryUsage().heapUsed, rss: process.memoryUsage().rss };
        const counts = store.raw.prepare("SELECT status, count(*) AS c FROM jobs GROUP BY status").all();
        console.log(JSON.stringify({
            node: process.version,
            baseline,
            afterFirst,
            afterSecond,
            first,
            second,
            jobsByStatus: Object.fromEntries(counts.map(r => [r.status, r.c])),
            heapGrowthFirstMiB: +((afterFirst.heap - baseline.heap) / 1048576).toFixed(2),
            heapGrowthTotalMiB: +((afterSecond.heap - baseline.heap) / 1048576).toFixed(2),
        }, null, 2));
        if (!first.ok || !second.ok) process.exitCode = 1;
    } finally {
        store.raw.close();
        rmSync(dir, { recursive: true, force: true });
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
