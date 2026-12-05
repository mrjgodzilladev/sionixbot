const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const { createStore } = require('../dist/core/store');
const { createStudio } = require('../dist/web/server');
const { discordOAuth } = require('../dist/web/oauth');

const guildId = '100000000000000001';
const foreignId = '100000000000000002';
const userId = '100000000000000005';
const appId = '100000000000000006';

test('OAuth callback rotates the session, enforces CSRF and revalidates guild access on every request', async () => {
    const store = createStore(':memory:');
    const guild = { id: guildId, name: 'Guild', channels: [], categories: [], roles: [],
        permissions: { roles: true, tickets: true, moderation: true } };
    let allowed = true;
    let time = 1000;
    const origin = 'http://127.0.0.1';
    let challenge;
    let exchanged = 0;
    const oauth = discordOAuth({
        clientId: appId, secret: 'test-secret', redirectUri: origin + '/auth/callback',
        async request(url, options) {
            assert.equal(options.redirect, 'error');
            if (url.endsWith('/token')) {
                exchanged++;
                assert.equal(options.body.get('code'), 'synthetic');
                assert.equal(options.body.get('redirect_uri'), origin + '/auth/callback');
                assert.equal(options.body.get('client_id'), appId);
                const { createHash } = require('node:crypto');
                assert.equal(createHash('sha256').update(options.body.get('code_verifier')).digest('base64url'), challenge);
                return Response.json({ access_token: 'temporary-token' });
            }
            assert.equal(options.headers.Authorization, 'Bearer temporary-token');
            return Response.json({ application: { id: appId }, scopes: ['identify'], user: { id: userId } });
        },
    });
    store.registrarAcao(foreignId, userId, userId, 'warn', 'foreign');
    store.registrarAcao(guildId, userId, userId, 'warn', '<b>literal</b>');
    store.enqueueJob('local-reminder', guildId, 'reminder', {}, time);
    store.enqueueJob('foreign-reminder', foreignId, 'reminder', {}, time);
    const server = createStudio({ store, oauth, origin, now: () => time, access: {
        ready: () => true, guilds: () => [guild, { id: foreignId }],
        authorize: (id, user) => allowed && id === guildId && user === userId ? guild : null,
    } });
    try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        async function call(path, { cookie, method = 'GET', csrf, body, requestOrigin = origin } = {}) {
            const http = require('node:http');
            return new Promise((resolve, reject) => {
                const headers = { Host: '127.0.0.1' };
                if (cookie) headers.Cookie = cookie;
                if (method !== 'GET') headers.Origin = requestOrigin;
                if (csrf) headers['X-CSRF-Token'] = csrf;
                if (body) headers['Content-Type'] = 'application/json';
                const req = http.request({ host: '127.0.0.1', port: server.address().port, path, method, headers }, res => {
                    const chunks = [];
                    res.on('data', chunk => chunks.push(chunk));
                    res.on('end', () => resolve({
                        status: res.statusCode, headers: res.headers,
                        json: () => JSON.parse(Buffer.concat(chunks).toString()),
                    }));
                });
                req.on('error', reject);
                req.end(body && JSON.stringify(body));
            });
        }
        const scope = '/api/guilds/' + guildId;
        const start = await call('/auth/login');
        assert.equal(start.status, 303);
        assert.match(start.headers['set-cookie'][0], /HttpOnly; SameSite=Lax/);
        const pending = start.headers['set-cookie'][0].split(';')[0];
        const redirect = new URL(start.headers.location);
        assert.equal(redirect.searchParams.get('code_challenge_method'), 'S256');
        challenge = redirect.searchParams.get('code_challenge');
        const callback = '/auth/callback?code=synthetic&state=' + redirect.searchParams.get('state');
        assert.equal((await call('/auth/callback?code=synthetic&state=invalid', { cookie: pending })).status, 401);
        const result = await call(callback, { cookie: pending });
        assert.equal(result.status, 303);
        assert.equal(result.headers.location, '/');
        const cookie = result.headers['set-cookie'][0].split(';')[0];
        assert.notEqual(cookie, pending);
        assert.equal((await call(callback, { cookie: pending })).status, 401);
        assert.equal(exchanged, 1);
        const session = (await call('/api/session', { cookie })).json();
        assert.equal(session.authenticated, true);
        assert.equal(JSON.stringify(session).includes('temporary-token'), false);
        const csrf = session.csrf;
        assert.deepEqual((await call('/api/guilds', { cookie })).json(), [{ id: guildId, name: guild.name }]);
        assert.equal((await call('/api/guilds/' + foreignId + '/moderation', { cookie })).status, 404);
        assert.equal((await call(scope + '/moderation', { cookie })).json().rows[0].motivo, '<b>literal</b>');
        assert.equal((await call(scope + '/moderation?filter=' + encodeURIComponent("x'"), { cookie })).json().rows.length, 0);
        const setup = (await call(scope + '/setup', { cookie })).json();
        const changes = { ...setup, prefix: '?' };
        const write = { cookie, csrf, method: 'PUT', body: changes };
        assert.equal((await call(scope + '/setup', { ...write, csrf: undefined })).status, 403);
        assert.equal((await call(scope + '/setup', { ...write, requestOrigin: 'https://example.invalid' })).status, 403);
        assert.equal((await call(scope + '/setup', { ...write, body: { ...changes, supportRoleId: foreignId } })).status, 422);
        assert.equal((await call(scope + '/setup', write)).status, 204);
        assert.equal((await call(scope + '/setup', write)).status, 409);
        const cancel = job => call(scope + '/cancel-reminder', {
            cookie, csrf, method: 'POST', body: { id: job, confirmed: true },
        });
        assert.equal((await cancel('foreign-reminder')).status, 409);
        assert.equal((await cancel('local-reminder')).status, 204);
        assert.equal((await cancel('local-reminder')).status, 409);
        allowed = false;
        assert.equal((await call(scope + '/setup', write)).status, 404);
        time += 3600_000;
        assert.equal((await call(scope + '/overview', { cookie })).status, 401);
        assert.match((await call('/')).headers['content-security-policy'], /frame-ancestors 'none'/);
        time += 60_000;
        for (let i = 0; i < 30; i++) assert.equal((await call('/auth/login')).status, 303);
        const limited = await call('/auth/login');
        assert.equal(limited.status, 429);
        assert.equal(limited.headers['retry-after'], '60');
    } finally {
        if (server.listening) await new Promise(resolve => server.close(resolve));
        store.raw.close();
    }
});

test('OAuth rejects a response issued for a different application', async () => {
    const oauth = discordOAuth({ clientId: appId, secret: 'fake', redirectUri: 'http://127.0.0.1/auth/callback',
        request: async url => Response.json(url.endsWith('/token') ? { access_token: 'fake' }
            : { application: { id: foreignId }, scopes: ['identify'], user: { id: userId } }),
    });
    await assert.rejects(oauth.identify('test', 'test'), /Identidade OAuth inválida/);
});
