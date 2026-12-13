// Processo filho descartável para ensaios de exclusividade (GOV-014).
// Vive em scripts/ (não em test/) porque o runner executa todo .js sob test/.
// Modos (argv[2]):
//   hold <readyFile>  — abre o banco via database.js (adquire o lock), sinaliza ready, fica vivo.
//   boot              — tenta abrir database.js uma vez, imprime BOOT_OK ou a recusa e sai.
const fs = require('node:fs');

const mode = process.argv[2];
try {
    const db = require('../dist/core/database');
    if (mode === 'boot') {
        console.log('BOOT_OK user_version=' + db.raw.prepare('PRAGMA user_version').get().user_version);
        db.raw.close();
        db.instanceLock?.release();
        process.exit(0);
    }
    if (mode === 'hold-slowstop') {
        const readyFile = process.argv[3];
        db.addWarn('G', 'U1', 'M', 'child lento');
        fs.writeFileSync(readyFile, String(process.pid));
        const keepalive = setInterval(() => {}, 1000);
        process.on('SIGTERM', () => {
            clearInterval(keepalive);
            setTimeout(() => {
                try { db.raw.close(); } catch { /* ok */ }
                try { db.instanceLock?.release(); } catch { /* ok */ }
                process.exit(0);
            }, 2500);
        });
    } else if (mode === 'hold') {
        const readyFile = process.argv[3];
        db.addWarn('G', 'U1', 'M', 'child vivo');
        fs.writeFileSync(readyFile, String(process.pid));
        const keepalive = setInterval(() => {}, 1000);
        const shutdown = () => {
            clearInterval(keepalive);
            try { db.raw.close(); } catch { /* já fechado */ }
            try { db.instanceLock?.release(); } catch { /* já liberado */ }
            process.exit(0);
        };
        process.on('SIGTERM', shutdown);
        process.on('SIGINT', shutdown);
    } else {
        console.error('modo desconhecido: ' + mode);
        process.exit(2);
    }
} catch (error) {
    console.error('BOOT_REFUSED ' + error.message);
    process.exit(3);
}
