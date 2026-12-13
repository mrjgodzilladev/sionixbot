const fs = require('node:fs');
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
    if (action === 'restore') {
        // Restore exige exclusividade (matriz operacional GOV-014): se o
        // diretório de destino está em uso por uma instância, recusar antes
        // de tocar em qualquer arquivo. Backup online NÃO exige lock.
        const outPath = path.resolve(output);
        const dir = path.dirname(outPath);
        if (fs.existsSync(dir)) {
            const { acquireInstanceLock, lockRefusalError } = require('./core/instance-lock');
            const handle = acquireInstanceLock(dir);
            if (!handle) throw lockRefusalError(dir);
            try { return await restoreDatabase(path.resolve(input), outPath); }
            finally { handle.release(); }
        }
        return restoreDatabase(path.resolve(input), outPath);
    }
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
