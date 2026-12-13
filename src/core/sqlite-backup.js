const fs = require('node:fs/promises');
const path = require('node:path');
const { Database, backup } = require('./sqlite-adapter');
const { APP_ID, schemaVersion } = require('./store');
const { LOCK_FILE } = require('./instance-lock');

// Identidade mínima do backup: presença de tabela isolada NÃO basta.
// Bancos versionados exigem o conjunto central atual; bancos legados
// (user_version = 0, anteriores ao versionamento) exigem o conjunto da
// migração inicial. application_id não-zero divergente = outra aplicação.
const CORE_TABLES = ['tickets', 'guild_settings', 'jobs', 'stats_mod', 'warns'];
const LEGACY_TABLES = ['warns', 'tickets', 'suggestions', 'polls', 'stats_mod', 'reminders'];

function verify(db) {
    if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok'
        || db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Falha de integridade SQLite.');
}

function assertIdentity(db) {
    const version = db.prepare('PRAGMA user_version').get().user_version;
    if (version > schemaVersion) throw new Error('Backup incompatível com SionixBot.');
    const appId = db.prepare('PRAGMA application_id').get().application_id;
    if (appId !== 0 && appId !== APP_ID) throw new Error('Banco pertence a outra aplicação.');
    const tables = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r => r.name));
    // Identidade por era: base comum a todas as versões + marcos de migração.
    const required = version === 0
        ? LEGACY_TABLES
        : CORE_TABLES.filter(name => (name !== 'jobs' || version >= 2) && (name !== 'guild_settings' || version >= 3));
    const missing = required.filter(name => !tables.has(name));
    if (missing.length) throw new Error(`Backup sem identidade SionixBot (faltam: ${missing.join(', ')}).`);
    return version;
}

async function copyDatabase(source, destination) {
    verify(source);
    // O banco de lock é infraestrutura de coordenação: nunca é destino de backup.
    if (path.basename(destination) === LOCK_FILE) {
        throw new Error('Destino recusado: .sionix.lock.db é o arquivo de exclusividade operacional.');
    }
    // Destino via symlink é recusado MESMO se dangling ('wx' seguiria o link
    // e criaria o alvo): backup nunca escreve através de link não solicitado.
    try {
        const st = await fs.lstat(destination);
        if (st.isSymbolicLink()) throw new Error('Destino do backup é um link simbólico; escolha um caminho real.');
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
    }
    const file = await fs.open(destination, 'wx', 0o600);
    try {
        await file.close();
        await backup(source, destination);
        const copy = new Database(destination, { readOnly: true });
        try {
            verify(copy);
            assertIdentity(copy);
        } finally {
            copy.close();
        }
    } catch (error) {
        await fs.unlink(destination).catch(() => {});
        throw error;
    }
}

async function restoreDatabase(source, destination) {
    const db = new Database(source, { readOnly: true });
    try {
        assertIdentity(db);
        await copyDatabase(db, destination);
    } finally {
        db.close();
    }
}

module.exports = { copyDatabase, restoreDatabase, assertIdentity };
