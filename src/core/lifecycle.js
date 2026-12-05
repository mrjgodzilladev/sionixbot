function createShutdown({ destroyClient, stopJobs, closeStore }) {
    let shutdown;
    return function stop() {
        shutdown ??= (async () => {
            try {
                await destroyClient();
            } finally {
                try {
                    await stopJobs();
                } finally {
                    closeStore();
                }
            }
        })();
        return shutdown;
    };
}

module.exports = { createShutdown };
