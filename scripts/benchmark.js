const { performance } = require('node:perf_hooks');
const { setTimeout: wait } = require('node:timers/promises');
const { mkdtempSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');

const startedAt = performance.now();
const { createStore } = require('../dist/core/store');
const { createJobRunner } = require('../dist/core/job-runner');
const { canCloseTicket } = require('../dist/core/authorization');

function measure(count, operation) {
    const times = [];
    for (let i = 0; i < count; i++) {
        const start = performance.now();
        operation(i);
        times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    return { samples: count, medianMs: times[Math.floor(count * 0.5)], p95Ms: times[Math.floor(count * 0.95)] };
}

async function run() {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-bench-'));
    const db = createStore(join(dir, 'benchmark.db'));
    try {
        const startupMs = performance.now() - startedAt;
        db.addWarn('synthetic', 'user', 'staff', 'sample');
        const sqliteRead = measure(5000, () => db.getWarns('synthetic', 'user'));
        const sqliteWrite = measure(5000, i => db.setAfk('synthetic', 'user', String(i)));
        const ticket = { guild_id: 'synthetic', channel_id: 'channel', user_id: 'user', status: 'aberto' };
        const actor = { guildId: 'synthetic', channelId: 'channel', userId: 'user', botManagesChannel: true };
        const interactionPolicy = measure(20000, () => canCloseTicket(ticket, actor));
        for (let i = 0; i < 500; i++) db.enqueueJob(String(i), 'synthetic', 'reminder', {}, 1);
        const pendingJobs = db.raw.prepare("SELECT count(*) AS count FROM jobs WHERE status='pending'").get().count;
        const runner = createJobRunner({ store: db, now: () => 1, perform: async () => {} });
        const memory = [];
        global.gc?.();
        memory.push(process.memoryUsage());
        const queueStarted = performance.now();
        for (let i = 0; i < 500; i++) {
            await runner.tick();
            if ((i + 1) % 100 === 0) {
                global.gc?.();
                memory.push(process.memoryUsage());
            }
        }
        const simulatedQueueMs = performance.now() - queueStarted;
        const cpu = process.cpuUsage();
        const idleStart = performance.now();
        for (let i = 0; i < 5; i++) {
            await wait(500);
            await runner.tick();
        }
        const idle = process.cpuUsage(cpu);
        console.log(JSON.stringify({
            node: process.version, platform: process.platform, arch: process.arch,
            startupMs, sqliteRead, sqliteWrite, interactionPolicy, pendingJobs, simulatedQueueMs,
            idle: { wallMs: performance.now() - idleStart, userMs: idle.user / 1000, systemMs: idle.system / 1000 },
            memoryBatches: memory.map(({ rss, heapUsed }, i) => ({ jobsProcessed: i * 100, rss, heapUsed })),
        }, null, 2));
    } finally {
        db.raw.close();
        rmSync(dir, { recursive: true, force: true });
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
