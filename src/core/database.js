const path = require('node:path');
const log = require('./logger');
const { createStore } = require('./store');
const { ensureDataDir } = require('./data-dir');

const dataDir = path.join(__dirname, '..', '..', 'data');
ensureDataDir(dataDir);
try {
    module.exports = createStore(path.join(dataDir, 'sionix.db'));
} catch (error) {
    throw new Error('Não foi possível abrir data/sionix.db. Consulte docs/migracao.md.', { cause: error });
}
log.info('Banco de dados conectado com sucesso! 🗄️');
