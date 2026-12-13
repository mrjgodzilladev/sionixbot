// Perfis de carga sintéticos (GOV-SIONIX-011 Etapa K): stores temporários,
// mistura de guilds/membros/tickets/jobs por perfil. Saída: JSON único.
// Os tetos do produto são respeitados (jobs pendentes ≤500/guild e ≤5000 total;
// quando um perfil os excederia, o excesso é enfileirado após drenar —
// medir throughput, não contornar limites).
const { performance } = require('node:perf_hooks');
const { mkdtempSync, rmSync, statSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { createStore, capacityReport } = require('../dist/core/store');

function stats(samples) {
    const sorted = [...samples].sort((a, b) => a - b);
    const pick = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
    return {
        n: sorted.length,
        totalMs: +sorted.reduce((s, v) => s + v, 0).toFixed(1),
        p50Ms: +pick(0.5).toFixed(3),
        p95Ms: +pick(0.95).toFixed(3),
        p99Ms: +pick(0.99).toFixed(3),
    };
}

const PROFILES = [
    { name: 'pequeno', guilds: 1, members: 100, tickets: 10, jobs: 50, eventsPerSec: 2 },
    { name: 'medio', guilds: 5, members: 1000, tickets: 50, jobs: 250, eventsPerSec: 10 },
    { name: 'grande', guilds: 20, members: 10000, tickets: 200, jobs: 1000, eventsPerSec: 30 },
    { name: 'estresse', guilds: 100, members: 100000, tickets: 1000, jobs: 5000, eventsPerSec: 100 },
];

async function runProfile(profile) {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-profile-'));
    const db = createStore(join(dir, 'profile.db'));
    try {
        const guildOf = i => `guild-${i % profile.guilds}`;
        const warnSamples = [];
        const warnStart = performance.now();
        for (let i = 0; i < profile.members; i++) {
            const s = performance.now();
            db.addWarn(guildOf(i), `member-${i}`, 'mod-bench', 'perfil sintético');
            if (i % 100 === 0) warnSamples.push(performance.now() - s);
        }
        const warnBatchMs = performance.now() - warnStart;

        const ticketSamples = [];
        for (let i = 0; i < profile.tickets; i++) {
            const s = performance.now();
            db.createTicket(guildOf(i), `chan-${i}`, `tuser-${i}`, 'Suporte');
            ticketSamples.push(performance.now() - s);
        }

        const jobSamples = [];
        let enqueued = 0;
        let claimed = 0;
        let nextJobId = 0;
        const jobStart = performance.now();
        while (enqueued < profile.jobs) {
            const room = Math.min(400, profile.jobs - enqueued);
            for (let i = 0; i < room; i++) {
                const g = nextJobId++;
                if (db.enqueueJob(`job-${g}`, guildOf(g), 'reminder', {}, 1)) enqueued++;
            }
            let job = db.claimJob(10, 1000);
            while (job) {
                const s = performance.now();
                db.settleJob(job.id, job.attempts, 'done', job.due_at, 'confirmed');
                jobSamples.push(performance.now() - s);
                claimed++;
                job = db.claimJob(10, 1000);
            }
            if (enqueued >= profile.jobs && claimed >= profile.jobs) break;
        }
        const jobBatchMs = performance.now() - jobStart;

        const capacityStart = performance.now();
        const capacity = capacityReport(db.raw);
        const capacityMs = performance.now() - capacityStart;
        const walPath = join(dir, 'profile.db-wal');
        const memory = process.memoryUsage();
        return {
            profile,
            warnWriteSampled: stats(warnSamples.length ? warnSamples : [0]),
            warnBatchMs: +warnBatchMs.toFixed(1),
            warnThroughputPerSec: +((profile.members / (warnBatchMs / 1000)).toFixed(0)),
            ticketCreate: ticketSamples.length ? stats(ticketSamples) : null,
            jobCycle: stats(jobSamples),
            jobBatchMs: +jobBatchMs.toFixed(1),
            claimed,
            capacityMs: +capacityMs.toFixed(2),
            dbBytes: capacity.bytes,
            walBytes: existsSync(walPath) ? statSync(walPath).size : 0,
            totalRows: capacity.totalRows,
            rss: memory.rss,
            heapUsed: memory.heapUsed,
            external: memory.external,
            arrayBuffers: memory.arrayBuffers,
        };
    } finally {
        db.raw.close();
        rmSync(dir, { recursive: true, force: true });
    }
}

async function main() {
    const profiles = [];
    for (const profile of PROFILES) profiles.push(await runProfile(profile));
    console.log(JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch, cpus: require('node:os').cpus().length, profiles }, null, 2));
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
