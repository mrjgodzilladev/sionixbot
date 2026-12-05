const LEASE_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

function createJobRunner({ store, perform, now = Date.now }) {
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
            }
            if (result === 'review_required') outcome = result;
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
        return outcome;
    }

    return { tick, drain: () => active };
}

module.exports = { createJobRunner };
