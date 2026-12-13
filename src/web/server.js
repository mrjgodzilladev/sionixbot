const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { random, sameSecret } = require('./oauth');
const { summary, setup, saveSetup, list, operations, security } = require('./community');
const { isStopping, trackOperation } = require('../core/lifecycle');

const cookieName = 'sionix_session';
const assets = {
    '/': ['index.html', 'text/html'],
    '/studio.css': ['studio.css', 'text/css'],
    '/studio.js': ['studio.js', 'text/javascript'],
};

function send(res, status, body) {
    if (body === undefined) return res.writeHead(status).end();
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
}

async function readBody(req) {
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return null;
    const bytes = [];
    let length = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
        length += chunk.length;
        if (length > 8192) {
            req.resume();
            return null;
        }
        bytes.push(chunk);
    }
    try {
        const value = JSON.parse(Buffer.concat(bytes).toString('utf8'));
        return value && !Array.isArray(value) && typeof value === 'object' ? value : null;
    } catch {
        return null;
    }
}

function createStudio({ origin, store, access, oauth, demo, operatorId, now = Date.now }) {
    const base = new URL(origin);
    const secure = base.protocol === 'https:';
    const sessions = new Map();
    const rates = new Map();
    const files = new Map(Object.entries(assets).map(([path, [name, type]]) =>
        [path, [readFileSync(join(__dirname, '../../web', name)), type]]));
    const cookie = (res, value, seconds) => res.setHeader('Set-Cookie',
        `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${secure ? '; Secure' : ''}`);
    function newSession(res, value, seconds) {
        if (sessions.size >= 1024) return false;
        const id = random();
        sessions.set(id, { ...value, expires: now() + seconds * 1000 });
        cookie(res, id, seconds);
        return true;
    }
    const server = http.createServer({ requestTimeout: 10_000, headersTimeout: 5_000, connectionsCheckingInterval: 2_000,
        maxHeaderSize: 8192 }, (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Referrer-Policy', 'no-referrer');
        if (secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
        void trackOperation(route(req, res)).catch(() => {
            if (!res.headersSent) send(res, 503, { error: 'Serviço temporariamente indisponível.' });
            else res.destroy();
        });
    });

    async function route(req, res) {
        if (req.headers.host !== base.host || !req.url?.startsWith('/') || req.url.startsWith('//')) return send(res, 400);
        const url = new URL(req.url, base);
        if (url.origin !== origin || (req.headers.origin && req.headers.origin !== origin)) return send(res, 403);
        const write = ['POST', 'PUT'].includes(req.method);
        if (req.method !== 'GET' && !write) return send(res, 405);
        if (write && isStopping()) return send(res, 503, { error: 'O bot está encerrando e não aceita novas operações agora. Tente novamente em instantes.' });
        const path = url.pathname;
        const file = files.get(path);
        if (!write && file) return res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8' }).end(file[0]);

        const current = now();
        for (const [id, value] of sessions) if (value.expires <= current) sessions.delete(id);
        for (const [key, value] of rates) if (value.expires <= current) rates.delete(key);
        const rateKey = `${req.socket.remoteAddress}:${path.startsWith('/auth/') ? 'auth' : 'api'}`;
        const rate = rates.get(rateKey) ?? { count: 0, expires: current + 60_000 };
        if (++rate.count > (path.startsWith('/auth/') ? 30 : 180)) {
            res.setHeader('Retry-After', String(Math.max(1, Math.ceil((rate.expires - current) / 1000))));
            return send(res, 429, { error: 'Muitas solicitações. Tente novamente em instantes.' });
        }
        rates.set(rateKey, rate);

        const id = /(?:^|;\s*)sionix_session=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
        const session = sessions.get(id);
        if (!write && path === '/auth/login' && oauth) {
            if (!access.ready()) return send(res, 503);
            const flow = oauth.begin();
            sessions.delete(id);
            if (!newSession(res, { flow }, 300)) return send(res, 503);
            return res.writeHead(303, { Location: flow.url }).end();
        }
        if (!write && path === '/auth/callback' && oauth) {
            if (!session?.flow || !sameSecret(url.searchParams.get('state'), session.flow.state)
                || url.searchParams.getAll('state').length !== 1 || url.searchParams.getAll('code').length !== 1
                || url.searchParams.has('error') || !access.ready()) return send(res, 401);
            sessions.delete(id);
            const code = url.searchParams.get('code');
            if (!code || code.length > 512) return send(res, 400);
            const user = await oauth.identify(code, session.flow.verifier);
            if (!access.ready() || !newSession(res, { user, csrf: random() }, 3600)) return send(res, 503);
            return res.writeHead(303, { Location: '/' }).end();
        }

        if (!write && path === '/api/session') {
            if (!session?.user && demo) {
                const csrf = random();
                if (!newSession(res, { user: demo.user, csrf }, 3600)) return send(res, 503);
                return send(res, 200, { authenticated: true, demo: true, csrf });
            }
            return send(res, 200, { authenticated: !!session?.user, demo: !!demo, csrf: session?.csrf });
        }
        if (!session?.user) return send(res, 401);
        if (write && (req.headers.origin !== origin || !sameSecret(req.headers['x-csrf-token'], session.csrf))) {
            return send(res, 403);
        }
        if (req.method === 'POST' && path === '/auth/logout') {
            sessions.delete(id);
            cookie(res, '', 0);
            return send(res, 204);
        }
        if (req.method === 'POST' && path === '/api/demo/reset' && demo) {
            demo.reset();
            return send(res, 204);
        }
        if (!access.ready()) return send(res, 503);
        if (!write && path === '/api/guilds') {
            const result = [];
            for (const guild of [...access.guilds()].slice(0, 50)) {
                const allowed = await access.authorize(guild.id, session.user.id);
                if (allowed) result.push({ id: guild.id, name: allowed.name });
            }
            return send(res, 200, result);
        }
        const match = /^\/api\/guilds\/(\d{17,20})\/([a-z-]+)$/.exec(path);
        if (!match) return send(res, 404);
        const [, guildId, view] = match;
        const body = write ? await readBody(req) : null;
        if (!sessions.has(id) || session.expires <= now()) return send(res, 401);
        const guild = await access.authorize(guildId, session.user.id);
        if (!guild || guild.id !== guildId) return send(res, 404);
        if (!sessions.has(id) || session.expires <= now()) return send(res, 401);
        if (req.method === 'PUT' && view === 'setup' && body) {
            if (!guild.permissions.roles || !guild.permissions.tickets) return send(res, 403);
            return send(res, saveSetup(store, guild, body));
        }
        if (req.method === 'POST' && view === 'cancel-reminder' && body?.confirmed === true
            && typeof body.id === 'string' && /^[a-zA-Z0-9:-]{1,80}$/.test(body.id)) {
            return send(res, store.cancelPendingReminder(guildId, body.id).changes ? 204 : 409);
        }
        if (req.method === 'POST' && view === 'close-ticket' && body?.confirmed === true
            && Number.isSafeInteger(body.id) && body.id > 0) {
            if (!guild.permissions.tickets && !guild.permissions.admin) return send(res, 403);
            const closed = await access.closeTicket(guildId, body.id, session.user.id);
            return send(res, closed ? 204 : 404);
        }
        if (write) return send(res, 400);
        if (view === 'overview') return send(res, 200, { ...summary(store, guildId), gateway: demo ? 'simulado' : 'conectado' });
        if (view === 'setup') return send(res, 200, setup(store, guild));
        if (view === 'security') return send(res, 200, security(store, guild));
        if (view === 'observability') {
            const diagnostics = operations(store, !!demo, operatorId === session.user.id);
            return diagnostics ? send(res, 200, diagnostics) : send(res, 404);
        }
        const page = Number(url.searchParams.get('page') ?? 1);
        const filter = url.searchParams.get('filter') ?? '';
        if (!Number.isSafeInteger(page) || page < 1 || page > 100 || filter.length > 32) return send(res, 400);
        const records = list(store, guild, view, page, filter);
        return records ? send(res, 200, records) : send(res, 404);
    }

    server.maxConnections = 64;
    server.setTimeout(15_000, socket => socket.destroy());
    server.once('close', () => sessions.clear());
    return server;
}

module.exports = { createStudio };
