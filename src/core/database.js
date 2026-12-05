const path = require('node:path');
const fs = require('node:fs');
const log = require('./logger');
const { createStore } = require('./store');

const dataDir = path.join(__dirname, '..', '..', 'data');
fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
try {
    module.exports = createStore(path.join(dataDir, 'sionix.db'));
} catch (error) {
    throw new Error('Não foi possível abrir data/sionix.db. Consulte docs/migracao.md.', { cause: error });
}
log.info('Banco de dados conectado com sucesso! 🗄️');
