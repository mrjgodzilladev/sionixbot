// Identidade de instalação e pertencimento da outbox (GOV-017A §25.3).
//
// Problema: a guarda de concorrência (lock no diretório) impede uso SIMULTÂNEO,
// mas não a reutilização SEQUENCIAL indevida — a instalação B poderia abrir a
// outbox da instalação A depois que A parou e replayar auditorias alheias no
// banco errado. A identidade fecha essa janela com um vínculo local simples:
//
// - Cada DATA_DIR ganha um identificador opaco aleatório persistido
//   (.sionix-install-id, 0600), criado uma única vez. Não é dado pessoal nem
//   segredo: é um UUID aleatório cuja função é igualdade de pertencimento.
// - O diretório da outbox efetiva (padrão ou AUDIT_OUTBOX_PATH) ganha um
//   marcador (.sionix-outbox-owner) com o HASH SHA-256 desse identificador.
//   O identificador em claro nunca é gravado no diretório da outbox.
//
// Regras: marcador ausente é criado sob a guarda/lock já detidos; marcador
// divergente NUNCA é sobrescrito, movido ou apagado pelo produto — a recusa
// orienta o operador a apontar a configuração para a própria outbox e
// reconciliar manualmente os registros antigos em janela de manutenção.
// Instalações anteriores a esta etapa ganham identidade+marcador no primeiro
// boot; nenhum registro existente é alterado.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');

const INSTALL_ID_FILE = '.sionix-install-id';
const OUTBOX_OWNER_FILE = '.sionix-outbox-owner';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function installIdPath(dataDir) {
    return path.join(dataDir, INSTALL_ID_FILE);
}

function outboxOwnerPath(outboxDir) {
    return path.join(outboxDir, OUTBOX_OWNER_FILE);
}

function installIdHash(installId) {
    return createHash('sha256').update(String(installId)).digest('hex');
}

// Lê a identidade existente sem criar nada (null se ausente/ilegível).
function readInstallId(dataDir) {
    try {
        const value = fs.readFileSync(installIdPath(dataDir), 'utf8').trim();
        return UUID_RE.test(value) ? value : null;
    } catch {
        return null;
    }
}

// Obtém ou cria a identidade do DATA_DIR (arquivo 0600, criação exclusiva).
// Em corrida de criação entre processos cooperativos sob o mesmo lock, o
// lock serializa; sem lock, o 'wx' garante um único criador e os demais leem.
function getOrCreateInstallId(dataDir) {
    const existing = readInstallId(dataDir);
    if (existing) return existing;
    const fresh = randomUUID();
    try {
        fs.writeFileSync(installIdPath(dataDir), fresh + '\n', { flag: 'wx', mode: 0o600 });
        return fresh;
    } catch (error) {
        if (error.code === 'EEXIST') {
            const raced = readInstallId(dataDir);
            if (raced) return raced;
        }
        throw error;
    }
}

function readOutboxOwner(outboxDir) {
    try {
        const parsed = JSON.parse(fs.readFileSync(outboxOwnerPath(outboxDir), 'utf8'));
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

// Estado do pertencimento SEM criar nada: 'absent' | 'match' | 'mismatch' | 'unreadable'.
function verifyOutboxOwner(outboxDir, installId) {
    let raw;
    try {
        raw = fs.readFileSync(outboxOwnerPath(outboxDir), 'utf8');
    } catch (error) {
        return error.code === 'ENOENT' ? { state: 'absent' } : { state: 'unreadable' };
    }
    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || typeof parsed.installIdHash !== 'string') {
            return { state: 'unreadable' };
        }
        return parsed.installIdHash === installIdHash(installId)
            ? { state: 'match', owner: parsed }
            : { state: 'mismatch', owner: parsed };
    } catch {
        return { state: 'unreadable' };
    }
}

// Cria o marcador quando ausente; recusa (sem tocar) quando divergente.
// Chamar SOMENTE já detendo a guarda do diretório/lock operacional.
function ensureOutboxOwner(outboxDir, installId) {
    const current = verifyOutboxOwner(outboxDir, installId);
    if (current.state === 'match') return { created: false };
    if (current.state === 'mismatch' || current.state === 'unreadable') {
        return { created: false, refused: current.state };
    }
    const payload = JSON.stringify({
        v: 1,
        installIdHash: installIdHash(installId),
        createdAt: new Date().toISOString(),
    }) + '\n';
    try {
        fs.writeFileSync(outboxOwnerPath(outboxDir), payload, { flag: 'wx', mode: 0o600 });
        return { created: true };
    } catch (error) {
        if (error.code === 'EEXIST') {
            const raced = verifyOutboxOwner(outboxDir, installId);
            return raced.state === 'match' ? { created: false } : { created: false, refused: raced.state };
        }
        throw error;
    }
}

module.exports = {
    INSTALL_ID_FILE, OUTBOX_OWNER_FILE,
    installIdPath, outboxOwnerPath, installIdHash,
    readInstallId, getOrCreateInstallId,
    readOutboxOwner, verifyOutboxOwner, ensureOutboxOwner,
};
