const fs = require('node:fs/promises');
const { Database, backup } = require('node:sqlite');

function verify(db) {
    if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok'
        || db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Falha de integridade SQLite.');
}

async function copyDatabase(source, destination) {
    verify(source);
    const file = await fs.open(destination, 'wx', 0o600);
    try {
        await file.close();
        await backup(source, destination);
        const copy = new Database(destination, { readOnly: true });
        try {
            verify(copy);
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
        const version = db.prepare('PRAGMA user_version').get().user_version;
        const known = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='tickets'").get();
        if (!known || version > require('./store').schemaVersion) throw new Error('Backup incompatível com SionixBot.');
        await copyDatabase(db, destination);
    } finally {
        db.close();
    }
}

module.exports = { copyDatabase, restoreDatabase };
