const BATCH_SIZE = 20;
const BUSY_DELAY = 25;
const MIN_IDLE_DELAY = 250;
const MAX_IDLE_DELAY = 4_000;

function startJobLoop(runner, onError = () => {}) {
    let timer;
    let stopped = false;
    let idleDelay = MIN_IDLE_DELAY;
    let cycle;

    async function run() {
        let delay;
        try {
            let count = 0;
            while (!stopped && count < BATCH_SIZE) {
                const outcome = await runner.tick();
                if (!outcome) break;
                count++;
                if (outcome === 'rate_limited') {
                    delay = MAX_IDLE_DELAY;
                    break;
                }
            }
            if (count) idleDelay = MIN_IDLE_DELAY;
            delay ??= count === BATCH_SIZE ? BUSY_DELAY : idleDelay;
            if (!count) idleDelay = Math.min(MAX_IDLE_DELAY, idleDelay * 2);
        } catch {
            onError();
            delay = MAX_IDLE_DELAY;
        } finally {
            if (!stopped) timer = setTimeout(schedule, delay).unref();
        }
    }

    function schedule() {
        cycle = run();
    }

    schedule();
    return async function stop() {
        stopped = true;
        clearTimeout(timer);
        await cycle;
    };
}

module.exports = { startJobLoop };
