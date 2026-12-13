const path = require('node:path');
const log = require('./logger');
const { createStore } = require('./store');
const { ensureDataDir, resolveDataDir, assessDataDir, statDbFile } = require('./data-dir');
const { acquireInstanceLock, lockRefusalError } = require('./instance-lock');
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
if (assess.fresh && resolved.explicit) {
    log.warn(`Instalação nova: o banco será criado em ${targetDb}. Se você esperava dados existentes (volume trocado/desmontado), PARE, restaure um backup verificado no caminho correto e só então continue.`);
}
let store;
try {
    store = createStore(targetDb);
} catch (error) {
    instanceLock.release();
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
// Outbox compartilhada entre instalações independentes mistura auditorias e
// pode replayar linhas na instalação errada: avisar quando ela mora fora
// do DATA_DIR efetivo (a precedência de AUDIT_OUTBOX_PATH segue intacta).
if (process.env.AUDIT_OUTBOX_PATH) {
    const outboxDir = path.resolve(path.dirname(process.env.AUDIT_OUTBOX_PATH));
    if (outboxDir !== path.resolve(dataDir)) {
        log.warn(`AUDIT_OUTBOX_PATH (${outboxDir}) está fora do DATA_DIR (${dataDir}): instalações independentes devem usar um outbox próprio cada uma.`);
    }
}
module.exports = store;
log.info('Banco de dados conectado com sucesso! 🗄️');
