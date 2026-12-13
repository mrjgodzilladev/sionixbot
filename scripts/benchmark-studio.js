const { Agent, get } = require('node:http');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const { setTimeout: wait } = require('node:timers/promises');
const { gzipSync } = require('node:zlib');
const { createStore } = require('../dist/core/store');
const { createStudio } = require('../dist/web/server');

const id = '100000000000000001';
const user = { id: '100000000000000002' };
const guild = { id, name: 'Sintética', permissions: { moderation: true } };

function sample(values) {
    const sorted = values.toSorted((a, b) => a - b);
    return { samples: values.length, medianMs: sorted[Math.floor(values.length / 2)],
        p95Ms: sorted[Math.ceil(values.length * 0.95) - 1] };
}

async function measure(size) {
    const store = createStore(':memory:');
    for (let i = 0; i < size; i++) {
        store.createTicket(id, 'channel-' + i, 'user-' + i, 'Sintética');
        store.registrarAcao(id, user.id, 'user-' + i, 'warn', 'Amostra');
    }
    const startup = performance.now();
    const origin = 'http://127.0.0.1:3842';
    const agent = new Agent({ keepAlive: true });
    function request(path, cookie) {
        return new Promise((resolve, reject) => {
            const req = get(origin + path, { agent, headers: cookie ? { Cookie: cookie } : {} }, res => {
                res.on('error', reject);
                res.resume();
                res.on('end', () => {
                    if (res.statusCode === 200) resolve(res.headers);
                    else reject(new Error('Status inesperado no benchmark HTTP: ' + res.statusCode));
                });
            });
            req.on('error', reject);
        });
    }
    const server = createStudio({ origin, store, access: {
        ready: () => true, guilds: () => [guild], authorize: () => guild,
    }, demo: { user } });
    try {
        server.listen(3842, '127.0.0.1');
        await once(server, 'listening');
        const startupMs = performance.now() - startup;
        const session = await request('/api/session');
        const cookie = session['set-cookie'][0].split(';')[0];
        const idleBefore = process.cpuUsage();
        await wait(500);
        const idle = process.cpuUsage(idleBefore);
        const memoryIdle = process.memoryUsage();
        const latencies = [];
        const activeBefore = process.cpuUsage();
        for (let i = 0; i < 100; i++) {
            const start = performance.now();
            await request('/api/guilds/' + id + (i % 2 ? '/overview' : '/moderation'), cookie);
            latencies.push(performance.now() - start);
        }
        const active = process.cpuUsage(activeBefore);
        const memoryActive = process.memoryUsage();
        const pages = store.raw.prepare('PRAGMA page_count').get().page_count;
        const pageSize = store.raw.prepare('PRAGMA page_size').get().page_size;
        return { recordsPerTable: size, startupMs, http: sample(latencies), sqliteBytes: pages * pageSize,
            idle: { durationMs: 500, cpuUs: idle.user + idle.system, rss: memoryIdle.rss, heap: memoryIdle.heapUsed },
            active: { cpuUs: active.user + active.system, rss: memoryActive.rss, heap: memoryActive.heapUsed } };
    } finally {
        agent.destroy();
        if (server.listening) await new Promise(resolve => server.close(resolve));
        store.raw.close();
    }
}

async function main() {
    const runs = [];
    for (const size of [20, 200, 2000]) {
        for (let repetition = 0; repetition < 3; repetition++) runs.push(await measure(size));
    }
    const assets = ['web/studio.js', 'web/studio.css'].map(path => ({ path, gzipBytes: gzipSync(readFileSync(path)).length }));
    console.log(JSON.stringify({ node: process.version, runs, assets }, null, 2));
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
