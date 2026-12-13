const log = require('./logger');

const LEASE_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

/**
 * Contrato gradual (Fase 2/Onda 5): JSDoc sem converter o arquivo inteiro.
 * @typedef {Object} JobRecord Linha de `jobs` como devolvida pelo store.
 * @property {string} id
 * @property {string} guild_id
 * @property {string} kind
 * @property {string} payload JSON serializado.
 * @property {string} status
 * @property {number} due_at
 * @property {number} attempts
 * @property {number|null} lease_until
 * @property {string|null} outcome
 * @typedef {Object} JobRunnerOptions
 * @property {any} store Store com claimJob/settleJob (ver core/store.js).
 * @property {(job: JobRecord, payload: any) => Promise<string|void>} perform
 *   Retorna outcome específico ('stale', 'review_required',
 *   'softban_recovered') ou void para sucesso padrão ('confirmed').
 * @property {() => number} [now]
 */

/**
 * @param {JobRunnerOptions} options
 * @returns {{ tick: () => Promise<string|undefined>, drain: () => Promise<any>|undefined }}
 */
function createJobRunner({ store, perform, now = Date.now, onFailed }) {
    let active;
    function tick() {
        if (active) return active;
        active = run().finally(() => { active = undefined; });
        return active;
    }

    async function run() {
        const job = store.claimJob(now(), LEASE_MS);
        if (!job) return;
        let status = 'done';
        let outcome = 'confirmed';
        let next = job.due_at;
        try {
            const result = await perform(job, JSON.parse(job.payload));
            if (result === 'stale') {
                status = 'cancelled';
                outcome = 'stale';
            } else if (typeof result === 'string' && result) {
                // Outcomes específicos por kind (ex.: 'review_required',
                // 'softban_recovered') ficam registrados para diagnóstico.
                outcome = result;
            }
        } catch (error) {
            const code = Number(error.status);
            const network = /^(ECONN|ETIMEDOUT|EAI_AGAIN|UND_ERR_)/.test(error.code || '');
            const temporary = [408, 425, 429].includes(code) || code >= 500 || network || error.name === 'AbortError';
            status = temporary && job.attempts < MAX_ATTEMPTS ? 'pending' : 'failed';
            outcome = code === 429 ? 'rate_limited' : temporary ? 'temporary_error' : 'permanent_error';
            if (status === 'pending') {
                const retryAfter = Number(error.retryAfter ?? 0);
                next = now() + Math.max(1000 * 2 ** job.attempts, Number.isFinite(retryAfter) ? retryAfter : 0);
            }
        }
        store.settleJob(job.id, job.attempts, status, next, outcome);
        if (status === 'failed') {
            // Exaustão nunca é silenciosa: log, callback de alerta (canal de
            // logs da guild, deduplicado por ser estado terminal) e Studio.
            log.error(`Job ${job.id} (${job.kind}) falhou após ${job.attempts} tentativa(s): ${outcome}. Revise manualmente.`);
            try { onFailed?.(job, outcome); } catch { /* alerta é best-effort */ }
        }
        return outcome;
    }

    return { tick, drain: () => active };
}

module.exports = { createJobRunner };
