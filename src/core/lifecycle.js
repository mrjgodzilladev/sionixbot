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
            // Timer REFERENCIADO de propósito: se for o único handle durante
            // a drenagem, unref deixaria o event loop esvaziar e o processo
            // sairia no meio do shutdown (cancelamento observado em CI 22.18).
            timer = setTimeout(() => resolve(false), remaining);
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
 * @property {(remainingMs: () => number) => (Promise<void>|void)} [destroyClient]
 *   Para Studio/Discord; recebe o orçamento restante (ms) para compor seus
 *   próprios tetos sem exceder o orçamento global.
 * @property {() => void} [closeStore] Fecha o SQLite (penúltimo).
 * @property {() => void} [releaseLock] Libera a exclusividade operacional (sempre por último, após o store).
 * @property {number} [drainTimeoutMs] Tetos por fase da drenagem de jobs/operações.
 * @property {number} [budgetMs] Orçamento GLOBAL do encerramento (todas as fases somadas).
 */

// Orçamento global único (#F-05): as fases compartilham UM deadline, em vez
// de somarem tetos individuais. O default alinha com o timer absoluto de
// exit() em index.js (SHUTDOWN_BUDGET_MS), que é apenas o backstop final.
const SHUTDOWN_BUDGET_MS = 20_000;

// Ordem segura de encerramento (dentro do orçamento global):
// 1) parar o agendador e drenar tarefas em andamento;
// 2) destruir o cliente Discord (o Studio é parado dentro de destroyClient,
//    com teto derivado do orçamento restante);
// 3) fechar o SQLite;
// 4) liberar a exclusão operacional por último (nunca antes dos dependentes).
// Esgotado o orçamento, close/release ainda executam (finally) e o erro é
// registrado — o processo nunca anuncia conclusão limpa com erro pendente.
/** @param {ShutdownOptions} options */
function createShutdown({ destroyClient, stopJobs, closeStore, releaseLock, drainTimeoutMs = 10_000, budgetMs = SHUTDOWN_BUDGET_MS }) {
    let shutdown;
    return function stop() {
        state.stopping = true;
        shutdown ??= (async () => {
            const deadline = Date.now() + budgetMs;
            const remainingMs = () => Math.max(0, deadline - Date.now());
            let firstError;
            const remember = (error) => { firstError ??= error; };

            try {
                if (stopJobs) {
                    let timedOut = false;
                    let timer;
                    const cap = Math.min(drainTimeoutMs, remainingMs());
                    await Promise.race([
                        Promise.resolve().then(() => stopJobs()),
                        new Promise(resolve => {
                            timer = setTimeout(() => { timedOut = true; resolve(); }, cap);
                        }),
                    ]).finally(() => clearTimeout(timer));
                    if (timedOut) {
                        log.error(`Drenagem de tarefas excedeu seu teto dentro do orçamento global; prosseguindo (tarefas restantes serão recuperadas na próxima inicialização).`);
                    }
                }
            } catch (error) {
                remember(error);
            }

            try {
                const drained = await drainInFlight(Math.min(drainTimeoutMs, remainingMs()));
                if (!drained) {
                    log.error(`Operações em andamento excederam a janela de drenagem dentro do orçamento global; prosseguindo (resíduo registrado em ARCHITECTURE_REVIEW).`);
                }
            } catch (error) {
                remember(error);
            }

            try {
                if (destroyClient) await destroyClient(remainingMs);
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

const sleepMs = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Destroy limitado COM cancelamento forçado verificado (#11640, F-01/F-02):
// Promise.race sozinho NÃO cancela o destroy subjacente. Sequência provada
// contra o @discordjs/ws 1.2.3 instalado (sondas com gateway falso local):
// 1) race do destroy normal (timeoutMs);
// 2) em timeout OU rejeição: snapshot dos shards internos
//    (`client.ws._ws.strategy.shards` — superfície real dos shards do
//    @discordjs/ws; os wrappers do discord.js não têm destroy/socket);
// 3) destroy do manager (`_ws.destroy`) com teto forceMs — é a ação que
//    efetivamente desarma reconexões;
// 4) terminate() dos sockets internos remanescentes (backstop);
// 5) verificação de quiescência: nenhum socket interno em CONNECTING/OPEN;
//    se algum persistir, termina de novo e, persistindo, retorna erro
//    visível (nunca sucesso silencioso).
// Rejeição do destroy normal é preservada como `error` no retorno e também
// entra no caminho forçado — nunca é confundida com sucesso limpo.
async function destroyClientBounded(client, { timeoutMs = 5000, forceMs = 2000, deadlineAt = null } = {}) {
    let timer;
    let destroyError = null;
    const destroyPromise = Promise.resolve().then(() => client.destroy()).catch(error => { destroyError = error; });
    const timedOut = await Promise.race([
        destroyPromise.then(() => false),
        new Promise(resolve => { timer = setTimeout(() => resolve(true), timeoutMs); }),
    ])
        .finally(() => clearTimeout(timer));
    if (!timedOut && !destroyError) return { forced: false };

    const innerShards = () => {
        try { return [...(client.ws?._ws?.strategy?.shards?.values?.() || [])]; } catch { return []; }
    };
    const snapshot = innerShards();
    let forceTimer;
    const raceForce = (promise) => Promise.race([
        Promise.resolve(promise).catch(() => {}),
        new Promise(resolve => { forceTimer = setTimeout(resolve, forceMs); }),
    ]).finally(() => clearTimeout(forceTimer));

    const manager = client.ws?._ws;
    if (manager && typeof manager.destroy === 'function') {
        await raceForce(manager.destroy({ code: 1000, reason: 'shutdown timeout' }));
    } else if (timedOut) {
        destroyError ??= new Error('manager interno do Gateway indisponivel para cancelamento forcado');
    }
    const terminateAll = () => {
        for (const inner of snapshot) {
            try { inner.connection?.terminate?.(); } catch { /* best-effort */ }
        }
        // Re-snapshot: shards criados durante a janela também são terminados.
        for (const inner of innerShards()) {
            if (!snapshot.includes(inner)) {
                try { inner.connection?.terminate?.(); } catch { /* best-effort */ }
            }
        }
    };
    terminateAll();
    const isLive = (inner) => {
        const rs = inner?.connection?.readyState;
        return rs === 0 /* CONNECTING */ || rs === 1 /* OPEN */;
    };
    // Quiescência observada (R1): o timer interno de reconexão do
    // @discordjs/ws é de ~500 ms — exigir janela sem atividade >= 600 ms
    // depois do último terminate, com teto total limitado.
    {
        // Deadline derivado do orçamento global quando o chamador o fornece:
        // a quiescência nunca ultrapassa o deadline (exceto o poll em curso).
        const qDeadline = Math.min(Date.now() + 1800, deadlineAt ?? Infinity);
        let lastActivityAt = Date.now();
        let stillLive = [];
        while (Date.now() < qDeadline) {
            stillLive = [...snapshot, ...innerShards().filter(s => !snapshot.includes(s))].filter(isLive);
            if (stillLive.length) {
                terminateAll();
                lastActivityAt = Date.now();
            } else if (Date.now() - lastActivityAt >= 600) {
                break;
            }
            await sleepMs(120);
        }
        if (stillLive.length) {
            destroyError ??= new Error('sockets do Gateway permaneceram abertos apos o cancelamento forcado');
        }
    }
    // Captura rejeição tardia do destroy original (pode assentar só depois
    // da força, com os sockets mortos) sem esperar indefinidamente.
    await Promise.race([destroyPromise, sleepMs(Math.min(forceMs, 500))]);
    return { forced: true, error: destroyError || undefined };
}

module.exports = { createShutdown, destroyClientBounded, isStopping, resetLifecycleForTests, trackOperation, drainInFlight, inFlightCount, SHUTDOWN_BUDGET_MS };
