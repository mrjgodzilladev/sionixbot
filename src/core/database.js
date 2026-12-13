const path = require('node:path');
const log = require('./logger');
const { createStore } = require('./store');
const { ensureDataDir, resolveDataDir, assessDataDir, statDbFile } = require('./data-dir');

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
if (assess.fresh && resolved.explicit) {
    log.warn(`Instalação nova: o banco será criado em ${targetDb}. Se você esperava dados existentes (volume trocado/desmontado), PARE, restaure um backup verificado no caminho correto e só então continue.`);
}
try {
    module.exports = createStore(targetDb);
} catch (error) {
    const shown = resolved.explicit ? targetDb : 'data/sionix.db';
    throw new Error(`Não foi possível abrir ${shown}. Consulte docs/migracao.md.`, { cause: error });
}
log.info('Banco de dados conectado com sucesso! 🗄️');
