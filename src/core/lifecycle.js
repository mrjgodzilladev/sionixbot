const log = require('./logger');

// Estado compartilhado de encerramento: assim que stop() é acionado, os
// handlers param de aceitar novas operações (ver interactionCreate/messageCreate).
const state = { stopping: false };

function isStopping() {
    return state.stopping;
}

function resetLifecycleForTests() {
    state.stopping = false;
    inFlight.clear();
}

// Rastreamento de operações em andamento (comandos, requisições do Studio):
// o encerramento drena também este conjunto, com o mesmo limite de tempo.
// Operações além do timeout são resíduo documentado (erros contidos, auditoria
// em outbox, jobs por lease) — ver ARCHITECTURE_REVIEW.md.
const inFlight = new Set();

function trackOperation(promise) {
    if (!promise || typeof promise.then !== 'function') return promise;
    inFlight.add(promise);
    promise.then(() => inFlight.delete(promise), () => inFlight.delete(promise));
    return promise;
}

function inFlightCount() {
    return inFlight.size;
}

async function drainInFlight(timeoutMs = 5000) {
    // Loop por snapshots: operações iniciadas durante a drenagem por outras
    // operações rastreadas também são aguardadas (dentro do mesmo orçamento).
    const deadline = Date.now() + timeoutMs;
    while (inFlight.size) {
        const remaining = deadline - Date.now();
        if (remaining <= 0) return false;
        let timer;
        const drained = Promise.allSettled([...inFlight]).then(() => true);
        const timedOut = new Promise(resolve => {
            timer = setTimeout(() => resolve(false), remaining);
            timer.unref?.();
        });
        const done = await Promise.race([drained, timedOut]);
        clearTimeout(timer);
        if (!done) return false;
    }
    return true;
}

/**
 * @typedef {Object} ShutdownOptions
 * @property {() => (Promise<void>|void)} [stopJobs] Para o agendador e drena jobs.
 * @property {() => (Promise<void>|void)} [destroyClient] Para Studio/Discord.
 * @property {() => void} [closeStore] Fecha o SQLite (penúltimo).
 * @property {() => void} [releaseLock] Libera a exclusividade operacional (sempre por último, após o store).
 * @property {number} [drainTimeoutMs] Limite da drenagem de jobs/operações.
 */

// Ordem segura de encerramento:
// 1) parar o agendador e drenar tarefas em andamento (com limite de tempo);
// 2) destruir o cliente Discord (o Studio é parado dentro de destroyClient);
// 3) fechar o SQLite;
// 4) liberar a exclusão operacional por último (nunca antes dos dependentes).
/** @param {ShutdownOptions} options */
function createShutdown({ destroyClient, stopJobs, closeStore, releaseLock, drainTimeoutMs = 10_000 }) {
    let shutdown;
    return function stop() {
        state.stopping = true;
        shutdown ??= (async () => {
            let firstError;
            const remember = (error) => { firstError ??= error; };

            try {
                if (stopJobs) {
                    let timedOut = false;
                    let timer;
                    await Promise.race([
                        Promise.resolve().then(() => stopJobs()),
                        new Promise(resolve => {
                            timer = setTimeout(() => { timedOut = true; resolve(); }, drainTimeoutMs);
                            timer.unref?.();
                        }),
                    ]).finally(() => clearTimeout(timer));
                    if (timedOut) {
                        log.error(`Drenagem de tarefas excedeu ${drainTimeoutMs} ms; prosseguindo com o encerramento (tarefas restantes serão recuperadas na próxima inicialização).`);
                    }
                }
            } catch (error) {
                remember(error);
            }

            try {
                const drained = await drainInFlight(drainTimeoutMs);
                if (!drained) {
                    log.error(`Operações em andamento excederam a janela de drenagem de ${drainTimeoutMs} ms; prosseguindo (resíduo registrado em ARCHITECTURE_REVIEW).`);
                }
            } catch (error) {
                remember(error);
            }

            try {
                if (destroyClient) await destroyClient();
            } catch (error) {
                remember(error);
            } finally {
                try {
                    if (closeStore) closeStore();
                } catch (error) {
                    remember(error);
                }
                try {
                    if (releaseLock) releaseLock();
                } catch (error) {
                    remember(error);
                }
            }

            if (firstError) throw firstError;
        })();
        return shutdown;
    };
}

module.exports = { createShutdown, isStopping, resetLifecycleForTests, trackOperation, drainInFlight, inFlightCount };
