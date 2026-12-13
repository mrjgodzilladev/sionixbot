const path = require('node:path');
const { Database } = require('./core/sqlite-adapter');
const { copyDatabase, restoreDatabase } = require('./core/sqlite-backup');
const { capacityReport } = require('./core/store');

async function run() {
    require('./core/runtime-policy').assertSupportedRuntime();
    const [action, input, output] = process.argv.slice(2);
    if (!input || !['backup', 'restore', 'report'].includes(action) || (action !== 'report' && !output)) {
        throw new Error('Uso: npm run data -- backup|restore ARQUIVO_ORIGEM ARQUIVO_NOVO | report ARQUIVO');
    }
    if (action === 'report') {
        const db = new Database(path.resolve(input), { readOnly: true });
        try {
            console.log(JSON.stringify(capacityReport(db)));
        } finally {
            db.close();
        }
        return;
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
