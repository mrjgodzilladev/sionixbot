const path = require('node:path');
const { Database } = require('node:sqlite');
const { copyDatabase, restoreDatabase } = require('./core/sqlite-backup');

async function run() {
    const [action, input, output] = process.argv.slice(2);
    if (!input || !output || !['backup', 'restore'].includes(action)) {
        throw new Error('Uso: npm run data -- backup|restore ARQUIVO_ORIGEM ARQUIVO_NOVO');
    }
    if (action === 'restore') return restoreDatabase(path.resolve(input), path.resolve(output));
    const db = new Database(path.resolve(input), { readOnly: true });
    try {
        await copyDatabase(db, path.resolve(output));
    } finally {
        db.close();
    }
}

run().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
