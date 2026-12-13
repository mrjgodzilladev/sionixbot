'use strict';

const http = require('node:http');
const { PermissionFlagsBits } = require('discord.js');

// Servidor HTTP local que reproduz os contratos REST que o SionixBot usa.
// Escuta EXCLUSIVAMENTE em loopback (127.0.0.1) em porta efêmera.
// Rate-limit: retry_after é FLOAT EM SEGUNDOS (doc oficial), headers
// X-RateLimit-* com Reset em epoch-seconds; global = 50 req/s por padrão.
function createRestContractServer(options = {}) {
    const appId = options.appId || '100000000000000099';
    const limits = options.limits || {}; // "POST /channels/:id/messages" -> {limit, windowMs}
    const globalLimit = options.globalLimit ?? 50;
    const state = {
        guilds: new Map(),
        channels: new Map(),
        messages: new Map(),
        roles: new Map(),
        bans: new Map(), // guildId:userId -> {reason}
        commands: new Map(), // guildId -> Map(name -> command)
        buckets: new Map(), // bucketKey -> {count, resetAt}
        globalWindow: { count: 0, resetAt: 0 },
        injections: new Map(), // routeKey -> fila de {status, body, delayMs, truncate}
        counters: { requests: 0 },
    };
    let seq = 0;
    const nextId = () => String(100000000000000000n + BigInt(++seq * 911));
    const routeKey = (method, pathname) => `${method} ${pathname.replace(/\/\d{17,20}/g, '/:id')}`;

    function bucketFor(method, pathname) {
        return routeKey(method, pathname).replace(/\/:id/g, (m, offset, str) => {
            // Top-level resource (guild/channel) entra na chave, como na API real.
            const parts = pathname.split('/');
            const idx = str.slice(0, offset).split('/').filter(Boolean).length;
            return `/${parts[idx] || ':id'}`;
        });
    }

    function checkLimit(req, res, method, pathname) {
        const now = Date.now();
        // Global (janela de 1s): 429 com escopo global.
        if (now > state.globalWindow.resetAt) state.globalWindow = { count: 0, resetAt: now + 1000 };
        state.globalWindow.count++;
        if (state.globalWindow.count > globalLimit) {
            const retryAfter = Math.max(0.001, (state.globalWindow.resetAt - now) / 1000);
            send(res, 429, { message: 'You are being rate limited.', retry_after: retryAfter, global: true }, {
                'Retry-After': String(Math.ceil(retryAfter)),
                'X-RateLimit-Global': 'true',
                'X-RateLimit-Scope': 'global',
            });
            return false;
        }
        const key = `${routeKey(method, pathname)}|${bucketFor(method, pathname)}`;
        const cfg = limits[routeKey(method, pathname)] || limits['*'] || null;
        if (!cfg) return true;
        let bucket = state.buckets.get(key);
        if (!bucket || now > bucket.resetAt) {
            bucket = { count: 0, resetAt: now + (cfg.windowMs || 1000), limit: cfg.limit };
            state.buckets.set(key, bucket);
        }
        bucket.count++;
        const remaining = Math.max(0, bucket.limit - bucket.count);
        const resetAfter = Math.max(0, (bucket.resetAt - now) / 1000);
        res.setHeader('X-RateLimit-Limit', String(bucket.limit));
        res.setHeader('X-RateLimit-Remaining', String(remaining));
        res.setHeader('X-RateLimit-Reset', String(Math.floor(bucket.resetAt / 1000)));
        res.setHeader('X-RateLimit-Reset-After', String(resetAfter));
        res.setHeader('X-RateLimit-Bucket', key);
        if (bucket.count > bucket.limit) {
            res.setHeader('X-RateLimit-Scope', 'user');
            send(res, 429, { message: 'You are being rate limited.', retry_after: resetAfter, global: false }, {
                'Retry-After': String(Math.ceil(resetAfter)),
            });
            return false;
        }
        return true;
    }

    function send(res, status, body, extraHeaders = {}) {
        const payload = body === undefined ? '' : JSON.stringify(body);
        res.writeHead(status, { 'Content-Type': 'application/json', ...extraHeaders });
        res.end(payload);
    }

    function error(res, status, code, message) {
        send(res, status, { message, code });
    }

    function readBody(req) {
        return new Promise(resolve => {
            const chunks = [];
            req.on('data', c => chunks.push(c));
            req.on('end', () => {
                const raw = Buffer.concat(chunks).toString('utf8');
                if (!raw) return resolve({});
                try { resolve(JSON.parse(raw)); } catch { resolve({ __malformed: true }); }
            });
            req.on('error', () => resolve({ __malformed: true }));
        });
    }

    const server = http.createServer(async (req, res) => {
        state.counters.requests++;
        const url = new URL(req.url, 'http://127.0.0.1');
        const key = routeKey(req.method, url.pathname);
        const injected = state.injections.get(key);
        if (injected?.length) {
            const spec = injected.shift();
            if (spec.delayMs) await new Promise(r => setTimeout(r, spec.delayMs));
            if (spec.truncate) {
                const body = Buffer.from(JSON.stringify(spec.body || { partial: true }));
                res.writeHead(spec.status || 200, { 'Content-Type': 'application/json' });
                res.end(body.subarray(0, Math.max(1, Math.floor(body.length / 2))));
                return;
            }
            return send(res, spec.status || 500, spec.body || { message: 'injected failure', code: 0 }, spec.headers || {});
        }
        if (req.headers.authorization && !/^Bot \S+$/.test(req.headers.authorization)) {
            return error(res, 401, 0, '401: Unauthorized');
        }
        if (!checkLimit(req, res, req.method, url.pathname)) return;
        const body = req.method === 'GET' ? {} : await readBody(req);
        if (body.__malformed) return error(res, 400, 0, 'Invalid JSON');
        const parts = url.pathname.split('/').filter(Boolean);
        try {
            // GET /applications/@me
            if (req.method === 'GET' && url.pathname === '/applications/@me') {
                return send(res, 200, { id: appId, name: 'SionixBot QA (contrato)', type: 1 });
            }
            if (req.method === 'GET' && url.pathname === '/test-redirect') {
                res.writeHead(302, { Location: 'https://discord.com/api/v10/applications/@me' });
                return res.end();
            }
            // Guilds
            if (parts[0] === 'guilds' && parts[1]) {
                const guildId = parts[1];
                const guild = state.guilds.get(guildId);
                if (req.method === 'GET' && parts.length === 2) {
                    if (!guild) return error(res, 404, 10004, 'Unknown Guild');
                    return send(res, 200, guild);
                }
                if (!guild) return error(res, 404, 10004, 'Unknown Guild');
                if (parts[2] === 'channels') {
                    if (req.method === 'GET') return send(res, 200, [...state.channels.values()].filter(c => c.guild_id === guildId));
                    if (req.method === 'POST') {
                        if (!body.name || String(body.name).length > 100) return error(res, 400, 50035, 'Invalid Form Body');
                        const channel = { id: nextId(), guild_id: guildId, name: String(body.name), type: body.type ?? 0, permission_overwrites: body.permission_overwrites || [] };
                        state.channels.set(channel.id, channel);
                        return send(res, 201, channel);
                    }
                }
                if (parts[2] === 'roles' && req.method === 'POST') {
                    const role = { id: nextId(), guild_id: guildId, name: String(body.name || 'qa-role'), permissions: String(body.permissions ?? '0'), position: body.position ?? 0, managed: false };
                    state.roles.set(role.id, role);
                    return send(res, 201, role);
                }
                if (parts[2] === 'commands') {
                    const byName = state.commands.get(guildId) || new Map();
                    state.commands.set(guildId, byName);
                    if (req.method === 'GET') return send(res, 200, [...byName.values()]);
                    if (req.method === 'POST') {
                        if (!body.name || !/^[a-z0-9_-]{1,32}$/.test(body.name)) return error(res, 400, 50035, 'Invalid Form Body');
                        const command = { id: nextId(), application_id: appId, guild_id: guildId, ...body };
                        byName.set(body.name, command);
                        return send(res, 201, command);
                    }
                }
                if (parts[2] === 'bans' && parts[3]) {
                    const banKey = `${guildId}:${parts[3]}`;
                    if (req.method === 'PUT') {
                        state.bans.set(banKey, { reason: body.delete_message_seconds != null ? String(body.reason || '') : String(body.reason || '') });
                        return res.writeHead(204).end();
                    }
                    if (req.method === 'DELETE') {
                        if (!state.bans.delete(banKey)) return error(res, 404, 10026, 'Unknown Ban');
                        return res.writeHead(204).end();
                    }
                    if (req.method === 'GET') {
                        const ban = state.bans.get(banKey);
                        if (!ban) return error(res, 404, 10026, 'Unknown Ban');
                        return send(res, 200, { user: { id: parts[3] }, reason: ban.reason });
                    }
                }
                if (parts[2] === 'members' && parts[3]) {
                    const memberKey = parts[3];
                    if (req.method === 'PATCH') {
                        if (!guild.members?.has(memberKey)) return error(res, 404, 10013, 'Unknown Member');
                        return send(res, 200, { user: { id: memberKey }, communication_disabled_until: body.communication_disabled_until || null });
                    }
                }
                return error(res, 404, 0, 'Unknown Route');
            }
            // Channels / messages
            if (parts[0] === 'channels' && parts[1]) {
                const channelId = parts[1];
                const channel = state.channels.get(channelId);
                if (!channel) return error(res, 404, 10003, 'Unknown Channel');
                if (parts[2] === 'messages' && req.method === 'POST') {
                    const message = { id: nextId(), channel_id: channelId, content: String(body.content || ''), author: { id: appId, bot: true } };
                    state.messages.set(message.id, message);
                    return send(res, 200, message);
                }
                if (parts[2] === 'messages' && parts[3]) {
                    const message = state.messages.get(parts[3]);
                    if (!message) return error(res, 404, 10008, 'Unknown Message');
                    if (req.method === 'PATCH') {
                        if (body.content != null) message.content = String(body.content);
                        return send(res, 200, message);
                    }
                    if (req.method === 'DELETE') {
                        state.messages.delete(parts[3]);
                        return res.writeHead(204).end();
                    }
                }
                return error(res, 404, 0, 'Unknown Route');
            }
            return error(res, 404, 0, 'Unknown Route');
        } catch (err) {
            return error(res, 500, 0, 'Internal contract error');
        }
    });

    return {
        state,
        inject(route, spec) {
            const queue = state.injections.get(route) || [];
            queue.push(spec);
            state.injections.set(route, queue);
        },
        seedGuild(guild) {
            state.guilds.set(guild.id, guild);
            for (const memberId of guild.memberIds || []) guild.members.set(memberId, { user: { id: memberId } });
            return guild;
        },
        listen() {
            return new Promise(resolve => {
                server.listen(0, '127.0.0.1', () => resolve({ baseUrl: `http://127.0.0.1:${server.address().port}`, server }));
            });
        },
        close() {
            return new Promise(resolve => server.close(() => resolve()));
        },
    };
}

module.exports = { createRestContractServer };
