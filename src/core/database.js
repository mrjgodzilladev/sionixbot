const path = require('node:path');
const log = require('./logger');
const { createStore } = require('./store');
const { ensureDataDir, resolveDataDir, assessDataDir, statDbFile } = require('./data-dir');
const { acquireInstanceLock, lockRefusalError } = require('./instance-lock');
const { getOrCreateInstallId, ensureOutboxOwner } = require('./install-identity');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..', '..');
const resolved = resolveDataDir(process.env, ROOT);
if (resolved.error) throw new Error(resolved.error);
const dataDir = resolved.dir;
const targetDb = path.join(dataDir, 'sionix.db');
const defaultDb = path.join(ROOT, 'data', 'sionix.db');
const assess = assessDataDir({
    dir: dataDir,
    explicit: resolved.explicit,
    allowEmpty: process.env.SIONIX_ALLOW_EMPTY_DATA_DIR === '1',
    defaultDbPath: defaultDb,
    statDb: statDbFile,
});
if (assess.action === 'refuse') {
    throw new Error(
        `DATA_DIR (${dataDir}) não contém um banco, mas existe um banco em ${defaultDb}. ` +
        'Revise DATA_DIR e se o volume persistente está montado, ou — se for uma instalação nova intencional — ' +
        'defina SIONIX_ALLOW_EMPTY_DATA_DIR=1. Nada foi criado nem movido.',
    );
}
ensureDataDir(dataDir);
// Exclusividade operacional ANTES de abrir/migrar o banco (GOV-014):
// outra instância viva sobre estes dados -> recusa SB-LOCK-001 sem tocar neles.
let instanceLock;
try {
    instanceLock = acquireInstanceLock(dataDir);
} catch (error) {
    throw new Error(
        `SB-LOCK-002 — Não foi possível estabelecer a exclusividade operacional (${error.message}). ` +
        'Se nenhuma instância está rodando, verifique o arquivo de lock (corrompido/permissões/espaço) com `npm run doctor` antes de removê-lo manualmente. Nada foi iniciado.',
        { cause: error },
    );
}
if (!instanceLock) throw lockRefusalError(dataDir);
// Guarda da outbox personalizada (V4-016C-03): se AUDIT_OUTBOX_PATH mora fora
// do DATA_DIR, a exclusividade desse diretório também é adquirida — duas
// instalações independentes não podem compartilhar a mesma outbox. O caminho
// configurado é preservado (nada é movido/copiado); só um arquivo de lock de
// coordenação novo pode aparecer no diretório da outbox.
let outboxGuard = null;
if (process.env.AUDIT_OUTBOX_PATH) {
    const outboxDir = path.resolve(path.dirname(process.env.AUDIT_OUTBOX_PATH));
    // Compara identidade REAL (symlink p/ dentro do DATA_DIR não é "fora"):
    const outboxReal = path.resolve(dataDir) === outboxDir ? outboxDir : (() => { try { fs.mkdirSync(outboxDir, { recursive: true, mode: 0o700 }); return fs.realpathSync(outboxDir); } catch { return outboxDir; } })();
    if (outboxReal !== fs.realpathSync(dataDir)) {
        try {
            fs.mkdirSync(outboxDir, { recursive: true, mode: 0o700 });
            outboxGuard = acquireInstanceLock(outboxDir);
        } catch (error) {
            instanceLock.release();
            throw new Error(`SB-LOCK-002 — Não foi possível estabelecer a proteção da outbox em ${outboxDir}: ${error.message} Corrija permissões/espaço ou volte AUDIT_OUTBOX_PATH para dentro do DATA_DIR. Nada foi iniciado.`, { cause: error });
        }
        if (!outboxGuard) {
            instanceLock.release();
            throw new Error(
                `SB-LOCK-003 — Outra instalação está utilizando a outbox em ${outboxDir}. ` +
                'Instalações independentes não podem compartilhar o mesmo arquivo de auditoria pendente. ' +
                'Aponte AUDIT_OUTBOX_PATH para um arquivo próprio desta instalação (padrao: dentro do DATA_DIR). Nenhum registro foi alterado.',
            );
        }
    }
}
// Identidade de instalação + pertencimento da outbox (GOV-017A §25.3): a
// guarda acima impede uso simultâneo; este vínculo impede a reutilização
// sequencial da outbox de OUTRA instalação (replay cruzado após a parada).
// Marcador divergente nunca é sobrescrito/removido automaticamente.
let installId;
try {
    installId = getOrCreateInstallId(dataDir);
} catch (error) {
    instanceLock.release();
    outboxGuard?.release();
    throw new Error(`SB-LOCK-002 — Não foi possível estabelecer a identidade desta instalação (${error.message}). Nada foi iniciado.`, { cause: error });
}
{
    const effectiveOutboxDir = process.env.AUDIT_OUTBOX_PATH
        ? path.resolve(path.dirname(process.env.AUDIT_OUTBOX_PATH))
        : path.resolve(dataDir);
    let owner;
    try {
        owner = ensureOutboxOwner(effectiveOutboxDir, installId);
    } catch (error) {
        instanceLock.release();
        outboxGuard?.release();
        throw new Error(`SB-LOCK-002 — Não foi possível verificar o pertencimento da outbox em ${effectiveOutboxDir} (${error.message}). Nada foi iniciado.`, { cause: error });
    }
    if (owner.refused) {
        instanceLock.release();
        outboxGuard?.release();
        throw new Error(
            `SB-LOCK-004 — A outbox em ${effectiveOutboxDir} pertence a outra instalação (identidade divergente). ` +
            'Por segurança, registros de auditoria de outra instalação nunca são reaproveitados: ' +
            'aponte AUDIT_OUTBOX_PATH para um arquivo próprio desta instalação (padrão: dentro do DATA_DIR) ' +
            'e reconcilie manualmente qualquer registro antigo em janela de manutenção. ' +
            'Nenhum arquivo foi movido, apagado ou alterado.',
        );
    }
}
if (assess.fresh && resolved.explicit) {
    log.warn(`Instalação nova: o banco será criado em ${targetDb}. Se você esperava dados existentes (volume trocado/desmontado), PARE, restaure um backup verificado no caminho correto e só então continue.`);
}
let store;
try {
    store = createStore(targetDb);
} catch (error) {
    instanceLock.release();
    outboxGuard?.release();
    const shown = resolved.explicit ? targetDb : 'data/sionix.db';
    throw new Error(`Não foi possível abrir ${shown}. Consulte docs/migracao.md.`, { cause: error });
}
// Permissão restrita do arquivo do banco em POSIX (melhor esforço, só o
// próprio arquivo — nunca diretórios arbitrários ou volumes inteiros).
try {
    if (process.platform !== 'win32' && (fs.statSync(targetDb).mode & 0o077) !== 0) {
        fs.chmodSync(targetDb, 0o600);
        log.warn(`Permissões do banco ajustadas para 0600 (${targetDb}).`);
    }
    for (const side of [`${targetDb}-wal`, `${targetDb}-shm`]) {
        try {
            if (fs.existsSync(side) && (fs.statSync(side).mode & 0o077) !== 0) fs.chmodSync(side, 0o600);
        } catch { /* best-effort: o diretório 0700 é a barreira principal */ }
    }
} catch { /* permissão é defesa adicional; o diretório 0700 continua a barreira principal */ }
store.instanceLock = instanceLock;
store.outboxGuard = outboxGuard;
store.installId = installId;
// Outbox fora do DATA_DIR fica sob guarda própria (adquirida acima): o aviso
// permanece para o operador entender o desenho escolhido.
if (process.env.AUDIT_OUTBOX_PATH && outboxGuard) {
    log.warn(`AUDIT_OUTBOX_PATH (${path.resolve(path.dirname(process.env.AUDIT_OUTBOX_PATH))}) está fora do DATA_DIR (${dataDir}): protegido por exclusividade própria; instalações independentes devem usar um outbox próprio cada uma.`);
}
module.exports = store;
log.info('Banco de dados conectado com sucesso! 🗄️');
