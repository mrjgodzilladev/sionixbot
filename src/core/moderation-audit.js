const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const log = require('./logger');
const { logModeracao } = require('./logs');
const { redact } = require('./redact');

// O resultado da ação no Discord e o registro da auditoria no SQLite são
// falhas independentes: se o banco cair depois da ação, o usuário não pode
// receber uma mensagem falsa de fracasso. Este módulo registra a auditoria
// com um opId idempotente (stats_mod.op_id) e, quando o SQLite falha,
// persiste a intenção em um outbox JSONL local para replay posterior.
/**
 * @typedef {Object} AuditEntry
 * @property {string} guildId
 * @property {string} moderatorId
 * @property {string} targetId
 * @property {string} action
 * @property {string} reason
 * @property {string} [opId] Idempotente; gerado quando ausente.
 * @typedef {Object} AuditResult
 * @property {boolean} recorded Gravado no SQLite.
 * @property {boolean} queued Enfileirado no outbox para reconciliação.
 * @property {string} opId
 * @property {boolean} [outboxFull] Outbox excedeu o teto de tamanho.
 *
 * Estados honestos (sem exatamente-uma-vez): confirmado (recorded),
 * pendente (queued), perdido-na-falha-dupla (ambos false, com log e nota
 * ao moderador). O sink é idempotente por op_id, então replay é seguro.
 */

const { resolveOutboxPath } = require('./data-dir');

const defaultOutboxPath = () => resolveOutboxPath(process.env, path.join(__dirname, '..', '..'));

let replayTimer;
function scheduleReplay(store) {
    if (replayTimer) return;
    replayTimer = setTimeout(() => {
        replayTimer = undefined;
        try {
            replayOutbox(store);
        } catch {
            scheduleReplay(store);
        }
    }, 60_000);
    replayTimer.unref?.();
}

// Texto honesto para o moderador conforme o estado real da auditoria:
// gravada (nada), só enfileirada (pendente) ou nem isso (falha dupla).
function auditNote(audit) {
    if (!audit || audit.recorded) return '';
    if (audit.queued) return '\nRegistro de auditoria pendente de reconciliação automática.';
    return '\nAtenção: a ação foi concluída, mas o registro de auditoria não pôde ser persistido nem enfileirado; verifique os logs operacionais.';
}

const DEFAULT_MAX_OUTBOX_BYTES = 5 * 1024 * 1024;

function fsyncDir(dir) {
    try {
        const fd = fs.openSync(dir, 'r');
        try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    } catch { /* plataforma limita fsync de diretório: best-effort */ }
}

// Reescrita do arquivo pendente é atômica (tmp + fsync + rename + fsync do
// diretório): um crash no meio nunca trunca as linhas ainda não reconciliadas.
function writeOutboxAtomically(file, lines) {
    const tmp = `${file}.tmp`;
    const fd = fs.openSync(tmp, 'w', 0o600);
    try {
        fs.writeSync(fd, lines.join('\n') + '\n');
        fs.fsyncSync(fd);
    } finally {
        fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
    fsyncDir(path.dirname(file));
}

/**
 * @param {any} store Store com registrarAcao (ver core/store.js).
 * @param {AuditEntry} entry
 * @param {string} [outboxPath]
 * @param {number} [maxBytes]
 * @returns {AuditResult}
 */
function recordModerationAudit(store, entry, outboxPath, maxBytes = DEFAULT_MAX_OUTBOX_BYTES) {
    const opId = entry.opId || randomUUID();
    // Minimização (V4-F2-05): motivo é texto livre digitado por moderadores.
    // Persistimos no máximo 500 caracteres e com padrões de segredo redigidos —
    // tanto no SQLite quanto no outbox (que pode ficar em disco por mais tempo).
    const reason = redact(String(entry.reason ?? '')).slice(0, 500);
    try {
        store.registrarAcao(entry.guildId, entry.moderatorId, entry.targetId, entry.action, reason, opId);
        return { recorded: true, queued: false, opId };
    } catch {
        const file = outboxPath || defaultOutboxPath();
        const line = JSON.stringify({
            opId, guildId: entry.guildId, moderatorId: entry.moderatorId,
            targetId: entry.targetId, action: entry.action, reason, at: Date.now(),
        }) + '\n';
        try {
            fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
            let currentSize = 0;
            try { currentSize = fs.statSync(file).size; } catch { /* arquivo ainda não existe */ }
            if (currentSize >= maxBytes) {
                log.error(`Outbox de auditoria excedeu o limite de ${maxBytes} bytes (op ${opId} não enfileirada); reconcilie manualmente.`);
                return { recorded: false, queued: false, opId, outboxFull: true };
            }
            // Arquivo pré-existente frouxo: apertar permissões (sem seguir symlink).
            try {
                const existing = fs.lstatSync(file);
                if (!existing.isSymbolicLink() && (existing.mode & 0o077) !== 0) fs.chmodSync(file, 0o600);
            } catch { /* arquivo novo: mode do openSync se aplica */ }
            const fd = fs.openSync(file, 'a', 0o600);
            try {
                fs.writeSync(fd, line);
                fs.fsyncSync(fd);
            } finally {
                fs.closeSync(fd);
            }
            fsyncDir(path.dirname(file));
            log.error(`Auditoria de moderação pendente (op ${opId}); será reconciliada automaticamente.`);
            scheduleReplay(store);
            return { recorded: false, queued: true, opId };
        } catch {
            log.error(`Falha ao registrar auditoria (op ${opId}) e ao enfileirar para reconciliação.`);
            return { recorded: false, queued: false, opId };
        }
    }
}

function replayOutbox(store, outboxPath) {
    const file = outboxPath || defaultOutboxPath();
    // Lock de instância do processo (best-effort): replay concorrente entre
    // processos não se aplica ao desenho single-instance; o lock impede
    // compaction dupla e replay simultâneo no mesmo processo/host.
    const lockPath = `${file}.lock`;
    let lockFd;
    try {
        lockFd = fs.openSync(lockPath, 'wx', 0o600);
    } catch (error) {
        if (error.code !== 'EEXIST') { scheduleReplay(store); return { replayed: 0, remaining: 0, malformed: 0, skipped: true }; }
        try {
            if (Date.now() - fs.statSync(lockPath).mtimeMs > 60_000) {
                fs.rmSync(lockPath, { force: true });
                lockFd = fs.openSync(lockPath, 'wx', 0o600);
            } else {
                scheduleReplay(store);
                return { replayed: 0, remaining: 0, malformed: 0, skipped: true };
            }
        } catch {
            scheduleReplay(store);
            return { replayed: 0, remaining: 0, malformed: 0, skipped: true };
        }
    }
    try {
        return replayOutboxLocked(store, file);
    } finally {
        try { fs.closeSync(lockFd); } catch { /* noop */ }
        try { fs.rmSync(lockPath, { force: true }); } catch { /* noop */ }
    }
}

function replayOutboxLocked(store, file) {
    let raw;
    try {
        raw = fs.readFileSync(file, 'utf8');
    } catch {
        return { replayed: 0, remaining: 0, malformed: 0 };
    }
    const pending = [];
    const quarantined = [];
    let replayed = 0;
    let malformed = 0;
    for (const line of raw.split('\n')) {
        if (!line.trim()) continue;
        let entry;
        try {
            entry = JSON.parse(line);
        } catch {
            // Linha malformada (envenenada) sai do caminho quente para
            // quarentena inspecionável em vez de bloquear o replay para sempre.
            malformed++;
            quarantined.push(line);
            continue;
        }
        try {
            // INSERT OR IGNORE por op_id torna o replay idempotente. A
            // minimização é reaplicada: linhas legadas/editadas à mão não
            // furam a redação ao entrar no SQLite.
            const reason = redact(String(entry.reason ?? '')).slice(0, 500);
            store.registrarAcao(entry.guildId, entry.moderatorId, entry.targetId, entry.action, reason, entry.opId);
            replayed++;
        } catch {
            pending.push(line);
        }
    }
    if (quarantined.length) {
        try {
            const badPath = `${file}.bad`;
            let badSize = 0;
            try { badSize = fs.statSync(badPath).size; } catch { /* ainda não existe */ }
            if (badSize < DEFAULT_MAX_OUTBOX_BYTES) {
                fs.appendFileSync(badPath, quarantined.join('\n') + '\n', { mode: 0o600 });
            } else {
                log.error(`Quarentena do outbox excedeu ${DEFAULT_MAX_OUTBOX_BYTES} bytes; linhas malformadas descartadas (${quarantined.length}).`);
            }
        } catch { /* quarentena é best-effort */ }
    }
    if (pending.length) writeOutboxAtomically(file, pending);
    else fs.rmSync(file, { force: true });
    if (pending.length) scheduleReplay(store);
    return { replayed, remaining: pending.length, malformed };
}

// Registra a auditoria e tenta o log no canal; falhas aqui nunca devem
// alterar a resposta já devida ao moderador sobre a ação no Discord.
async function finalizeModeration({ store, client, guildId, moderatorId, targetId, action, reason, moderatorUser, targetUser, extra, outboxPath }) {
    const audit = recordModerationAudit(store, { guildId, moderatorId, targetId, action, reason }, outboxPath);
    const safeReason = redact(String(reason ?? '')).slice(0, 500);
    const safeExtra = extra == null ? extra : redact(String(extra)).slice(0, 200);
    try {
        await logModeracao(client, { guildId, acao: action, moderador: moderatorUser, alvo: targetUser, motivo: safeReason, extra: safeExtra });
    } catch (error) {
        log.error('Falha no log de moderação em canal:', error.message);
    }
    return audit;
}

module.exports = { recordModerationAudit, replayOutbox, finalizeModeration, auditNote, defaultOutboxPath, DEFAULT_MAX_OUTBOX_BYTES };
