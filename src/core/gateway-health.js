// Saúde do Gateway por shard (regressão discord.js #11626 + remediação F-03/F-04/F-07/F-10).
//
// Fonte de verdade: o estado INDIVIDUAL de cada shard em `client.ws.shards`
// (wrappers do discord.js). `client.isReady()` e `client.ws.status` são
// agregados do manager e podem permanecer "pronto" após uma desconexão
// (upstream #11626) — servem apenas como fallback quando nenhum shard é
// exposto.
//
// Enumeração (discord.js 14.27.0 instalado, `util/Status` do wrapper —
// NÃO confundir com `WebSocketShardStatus` do @discordjs/ws):
//   Ready=0, Connecting=1, Reconnecting=2, Idle=3, Nearly=4,
//   Disconnected=5, WaitingForGuilds=6, Identifying=7, Resuming=8.
//
// Níveis resultantes (sem falsos-operacional):
// - destroyed:    manager destruído (ws.destroyed) — nunca operacional,
//                 mesmo que um shard reviva isoladamente.
// - ready:        todos os shards Ready(0) — único nível "operacional".
// - syncing:      READY recebido, sincronizando guilds (algum
//                 WaitingForGuilds) — conectado, mas NÃO pronto p/ Studio.
// - connecting:   algum Connecting/Identifying domina a leitura.
// - resuming:     algum Reconnecting/Resuming (sem desconectados).
// - disconnected: algum Disconnected/Idle/Nearly (precedência sobre
//                 connecting/resuming em estados mistos — F-10).
// - unknown:      sem shards e isReady() falso/indisponível.

const SHARD_READY = 0;
const SHARD_CONNECTING = 1;
const SHARD_RECONNECTING = 2;
const SHARD_IDLE = 3;
const SHARD_NEARLY = 4;
const SHARD_DISCONNECTED = 5;
const SHARD_WAITING_FOR_GUILDS = 6;
const SHARD_IDENTIFYING = 7;
const SHARD_RESUMING = 8;

function shardsOf(client) {
    const shards = client?.ws?.shards;
    if (!shards) return [];
    if (typeof shards.values === 'function') return [...shards.values()];
    return Object.values(shards);
}

// Latência válida somente se número finito >= 0 (sem coerções de
// null/"" para 0, sem strings numéricas) — F-07.
function shardPing(shard) {
    const p = shard?.ping;
    return typeof p === 'number' && Number.isFinite(p) && p >= 0 ? Math.round(p) : null;
}

function isShardReady(shard) {
    return shard?.status === SHARD_READY;
}

function isShardSyncing(shard) {
    return shard?.status === SHARD_READY || shard?.status === SHARD_WAITING_FOR_GUILDS;
}

/**
 * @param {any} client cliente discord.js (ou fake com a mesma superfície)
 * @returns {{level: 'destroyed'|'ready'|'syncing'|'connecting'|'resuming'|'disconnected'|'unknown',
 *   operational: boolean, connected: boolean, pingMs: number|null,
 *   shardCount: number, readyShards: number, destroyed: boolean, viaFallback: boolean}}
 */
function evaluateGatewayHealth(client) {
    let shards = [];
    let destroyed = false;
    try {
        destroyed = client?.ws?.destroyed === true;
        shards = destroyed ? [] : shardsOf(client);
    } catch {
        return { level: 'unknown', operational: false, connected: false, pingMs: null, shardCount: 0, readyShards: 0, destroyed: false, viaFallback: true };
    }
    if (destroyed) {
        return { level: 'destroyed', operational: false, connected: false, pingMs: null, shardCount: shards.length, readyShards: 0, destroyed: true, viaFallback: false };
    }
    if (shards.length === 0) {
        let ready = false;
        try { ready = typeof client?.isReady === 'function' ? client.isReady() === true : false; } catch { ready = false; }
        return {
            level: ready ? 'ready' : 'unknown',
            operational: ready,
            connected: ready,
            pingMs: ready ? shardPing(client?.ws) : null,
            shardCount: 0, readyShards: 0, destroyed: false, viaFallback: true,
        };
    }
    const readyShards = shards.filter(isShardReady).length;
    const syncingShards = shards.filter(isShardSyncing).length;
    let level;
    if (shards.some(s => s?.status === SHARD_DISCONNECTED || s?.status === SHARD_IDLE || s?.status === SHARD_NEARLY)) level = 'disconnected';
    else if (shards.some(s => s?.status === SHARD_RECONNECTING || s?.status === SHARD_RESUMING)) level = 'resuming';
    else if (shards.some(s => s?.status === SHARD_CONNECTING || s?.status === SHARD_IDENTIFYING)) level = 'connecting';
    else if (syncingShards === shards.length) level = readyShards === shards.length ? 'ready' : 'syncing';
    else level = 'disconnected';
    const operational = level === 'ready';
    const connected = operational || level === 'syncing';
    let pingMs = null;
    if (connected) {
        const pings = shards.map(shardPing).filter(p => p !== null);
        pingMs = pings.length ? Math.min(...pings) : null;
    }
    return { level, operational, connected, pingMs, shardCount: shards.length, readyShards, destroyed: false, viaFallback: false };
}

module.exports = {
    evaluateGatewayHealth,
    SHARD_READY, SHARD_CONNECTING, SHARD_RECONNECTING, SHARD_IDLE, SHARD_NEARLY,
    SHARD_DISCONNECTED, SHARD_WAITING_FOR_GUILDS, SHARD_IDENTIFYING, SHARD_RESUMING,
};
