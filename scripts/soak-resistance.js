// Soak de resistência sintético (GOV-016C Etapa 12.3): churn representativo
// (jobs + config + auditoria/outbox) com amostragem periódica de memória.
// Uso (dev, dentro do runner isolado): node scripts/soak-resistance.js [segundos]
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createStore } = require('../dist/core/store');
const { createJobRunner } = require('../dist/core/job-runner');
const { recordModerationAudit, replayOutbox } = require('../dist/core/moderation-audit');

const DURATION_MS = Math.max(5000, Number(process.argv[2] || 300) * 1000);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sionixbot-soak-'));
const db = createStore(path.join(dir, 'soak.db'));
const outboxPath = path.join(dir, 'audit-outbox.jsonl');
const failingStore = { registrarAcao() { throw new Error('sqlite indisponivel (simulado)'); } };
let done = 0;
let seq = 0;
let outboxWrites = 0;
const runner = createJobRunner({
    store: db,
    perform: async (job, payload) => {
        if (payload.message === 'falha-transitoria' && job.attempts < 2) {
            throw Object.assign(new Error('503 simulado'), { status: 503 });
        }
        done++;
    },
    now: Date.now,
});
const started = Date.now();
const samples = [];
function sample() {
    const m = process.memoryUsage();
    const row = {
        t: Math.round((Date.now() - started) / 1000),
        rssMB: +(m.rss / 1048576).toFixed(1),
        heapMB: +(m.heapUsed / 1048576).toFixed(1),
        externalMB: +(m.external / 1048576).toFixed(1),
        done,
        pending: db.raw.prepare("SELECT count(*) c FROM jobs WHERE status IN ('pending','running')").get().c,
        dbBytes: db.getCapacity().bytes,
    };
    samples.push(row);
    console.log(`t=${row.t}s rssMB=${row.rssMB} heapMB=${row.heapMB} done=${row.done} pending=${row.pending} dbBytes=${row.dbBytes}`);
}
const churn = setInterval(async () => {
    for (let i = 0; i < 10; i++) {
        seq++;
        const transient = seq % 37 === 0;
        db.enqueueJob(`soak-${seq}`, 'G' + (seq % 5), 'reminder',
            { userId: 'u' + (seq % 50), message: transient ? 'falha-transitoria' : 'sintético' }, Date.now() - 1000);
    }
    // ciclo de configuração (leitura/escrita otimista)
    const g = 'G' + (seq % 5);
    try { db.updateSettings?.(g, s => { s._soak = (s._soak || 0) + 1; }); } catch { /* método opcional */ }
    // auditoria via outbox a cada ~10 ciclos + replay
    if (seq % 100 < 10) {
        const r = recordModerationAudit(failingStore, { guildId: g, moderatorId: 'mod-soak', targetId: 'alvo-soak', action: 'warn', reason: 'soak sintético' }, outboxPath);
        if (r.queued) outboxWrites++;
    }
    if (seq % 200 < 10) replayOutbox(db, outboxPath);
    // drena o que venceu (tick processa 1 job por chamada)
    for (let guard = 0; guard < 500; guard++) {
        const out = await runner.tick();
        if (out === undefined) break;
    }
}, 100);
const sampler = setInterval(sample, 15000);
sample();
const finish = setInterval(() => {
    if (Date.now() - started >= DURATION_MS) {
        clearInterval(churn); clearInterval(sampler);
        const quick = db.raw.prepare('PRAGMA quick_check(1)').get().quick_check;
        const summary = {
            durationSec: Math.round((Date.now() - started) / 1000),
            done, enqueued: seq, outboxWrites,
            rssFirstMB: samples[0]?.rssMB, rssLastMB: samples.at(-1)?.rssMB,
            rssMaxMB: Math.max(...samples.map(s => s.rssMB)),
            heapFirstMB: samples[0]?.heapMB, heapLastMB: samples.at(-1)?.heapMB,
            quickCheck: quick,
            pendingFinal: db.raw.prepare("SELECT count(*) c FROM jobs WHERE status IN ('pending','running')").get().c,
            failedFinal: db.raw.prepare("SELECT count(*) c FROM jobs WHERE status='failed'").get().c,
        };
        console.log('SOAK_SUMMARY ' + JSON.stringify(summary));
        console.log('SOAK_CSV\nt,rssMB,heapMB,done,pending,dbBytes\n' + samples.map(s => `${s.t},${s.rssMB},${s.heapMB},${s.done},${s.pending},${s.dbBytes}`).join('\n'));
        db.raw.close();
        fs.rmSync(dir, { recursive: true, force: true });
        process.exit(0);
    }
}, 1000);
