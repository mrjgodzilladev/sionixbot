'use strict';

const { evaluatePreflight, assertBotIdentity, assertGuildAllowed } = require('./preflight');

// Executor oficial (únicas superfícies públicas, via fetch injetado).
// GOV-SIONIX-011: transporte live está BLOQUEADO por construção — mesmo com
// todas as variáveis autorizadas, construir um executor live lança erro antes
// de qualquer rede. O modo contract roda exclusivamente contra loopback local.
const LIVE_TRANSPORT_BLOCKED = 'transporte live bloqueado nesta build (GOV-SIONIX-011): requer autorização específica separada e revisão das operações permitidas';

function isLoopbackBaseUrl(baseUrl) {
    try {
        const url = new URL(baseUrl);
        return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '::1'].includes(url.hostname);
    } catch {
        return false;
    }
}

class ContractHttpError extends Error {
    constructor(status, code, message, headers = {}) {
        super(message);
        this.name = 'ContractHttpError';
        this.status = status;
        this.code = code;
        this.headers = headers;
    }
}

function createExecutor({ baseUrl, token, mode = 'contract', fetchImpl = globalThis.fetch, sleep = (ms) => new Promise(r => setTimeout(r, ms)), maxRetries = 2, env = process.env } = {}) {
    if (mode === 'live-readonly' || mode === 'live-apply') {
        throw new Error(LIVE_TRANSPORT_BLOCKED);
    }
    if (mode !== 'contract' && mode !== 'dry-run' && mode !== 'offline') {
        throw new Error(`modo inválido para o executor: ${mode}`);
    }
    if (!isLoopbackBaseUrl(baseUrl)) {
        throw new Error(`baseUrl não-loopback recusada neste estágio: ${String(baseUrl).slice(0, 40)}`);
    }
    if (typeof token !== 'string' || !/^Bot \S+$/.test(token)) {
        throw new Error('token inválido para o executor de contrato (esperado "Bot <sintético>")');
    }
    const buckets = new Map();

    const baseOrigin = new URL(baseUrl).origin;
    async function request(method, pathName, { body, dryRunPlan = null } = {}) {
        const mutating = !['GET', 'HEAD'].includes(method);
        if (mode === 'dry-run' && mutating) {
            return { dryRun: true, planned: dryRunPlan || { method, path: pathName, body: body ?? null } };
        }
        const url = new URL(pathName, baseUrl);
        // Fronteira de request (A1): a URL resolvida precisa continuar na
        // origem loopback configurada — absoluta externa ou protocol-relative
        // são recusadas ANTES de qualquer fetch (nenhum token sai daqui).
        if (url.protocol !== 'http:' || url.origin !== baseOrigin) {
            throw new Error(`request recusado: origem fora do loopback autorizado (${url.origin})`);
        }
        let attempt = 0;
        for (;;) {
            attempt++;
            let response;
            try {
                response = await fetchImpl(url, {
                    method,
                    headers: { Authorization: token, 'Content-Type': 'application/json' },
                    body: body ? JSON.stringify(body) : undefined,
                    redirect: 'error',
                });
            } catch (error) {
                if (attempt <= maxRetries) {
                    await sleep(100 * 2 ** (attempt - 1));
                    continue;
                }
                throw error;
            }
            const headers = Object.fromEntries(response.headers.entries());
            const bucket = headers['x-ratelimit-bucket'];
            if (bucket) buckets.set(bucket, headers);
            if (response.status === 429) {
                let retryAfterSec = Number(headers['retry-after'] ?? 0);
                try {
                    const parsed = await response.clone().json();
                    if (Number.isFinite(parsed?.retry_after)) retryAfterSec = parsed.retry_after;
                } catch { /* mantém o header */ }
                if (attempt <= maxRetries) {
                    await sleep(Math.ceil(retryAfterSec * 1000)); // retry_after é FLOAT EM SEGUNDOS (doc oficial)
                    continue;
                }
                throw new ContractHttpError(429, 0, `rate limited após ${attempt} tentativas; retry_after=${retryAfterSec}s`, headers);
            }
            if (response.status >= 500 && attempt <= maxRetries) {
                await sleep(100 * 2 ** (attempt - 1));
                continue;
            }
            if (response.status === 204) return null;
            const text = await response.text();
            let parsed = null;
            try { parsed = text ? JSON.parse(text) : null; } catch {
                throw new ContractHttpError(response.status, 0, `resposta não-JSON (contrato inválido): ${text.slice(0, 80)}`, headers);
            }
            if (!response.ok) {
                const { redact } = require('../dist/core/redact');
                throw new ContractHttpError(response.status, parsed?.code ?? 0, redact(String(parsed?.message || `HTTP ${response.status}`)).slice(0, 300), headers);
            }
            return parsed;
        }
    }

    const executor = {
        mode,
        buckets,
        request,
        async verifyIdentity() {
            const app = await request('GET', '/applications/@me');
            assertBotIdentity(app.id, env);
            return app;
        },
        async verifyGuild(guildId) {
            assertGuildAllowed(guildId, env);
            return request('GET', `/guilds/${guildId}`);
        },
        planRegisterCommands(guildId, commands) {
            assertGuildAllowed(guildId, env);
            return commands.map(command => ({ method: 'POST', path: `/guilds/${guildId}/commands`, body: command }));
        },
        async registerCommands(guildId, commands, { dryRun = mode === 'dry-run' } = {}) {
            const plan = executor.planRegisterCommands(guildId, commands);
            if (dryRun) return { dryRun: true, planned: plan.length, plan };
            const results = [];
            for (const step of plan) results.push(await request(step.method, step.path, { body: step.body }));
            return { dryRun: false, planned: plan.length, results };
        },
        planProvision(guildId, { channels = [], roles = [] } = {}) {
            assertGuildAllowed(guildId, env);
            return [
                ...roles.map(role => ({ method: 'POST', path: `/guilds/${guildId}/roles`, body: role })),
                ...channels.map(channel => ({ method: 'POST', path: `/guilds/${guildId}/channels`, body: channel })),
            ];
        },
    };
    return executor;
}

module.exports = { createExecutor, isLoopbackBaseUrl, ContractHttpError, LIVE_TRANSPORT_BLOCKED };
