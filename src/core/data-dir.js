const fs = require('node:fs');
const log = require('./logger');

// Garante o diretório de dados da aplicação com permissões restritivas.
// - Criação com 0o700 quando ausente.
// - Instalação antiga com permissões frouxas: ajusta SOMENTE este diretório
//   conhecido da aplicação (nunca caminhos arbitrários do usuário).
// - Link simbólico: não segue nem altera o alvo; apenas avisa (instalação
//   intencional pode usar volume linkado — decisão do operador).
// Nunca lança por causa de permalink/permissão: degrada para aviso no log
// para não impedir a inicialização em instalações legadas exóticas.
function ensureDataDir(dir) {
    let created = false;
    try {
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
            created = true;
        }
    } catch (error) {
        log.error('Falha ao criar diretório de dados:', error.message);
        return { created: false, adjusted: false, symlink: false };
    }
    try {
        const stat = fs.lstatSync(dir);
        if (stat.isSymbolicLink()) {
            log.warn(`Diretório de dados ${dir} é um link simbólico; permissões não foram ajustadas automaticamente.`);
            return { created, adjusted: false, symlink: true };
        }
        if ((stat.mode & 0o077) !== 0) {
            fs.chmodSync(dir, 0o700);
            log.warn(`Permissões do diretório de dados ajustadas para 0700 (${dir}).`);
            return { created, adjusted: true, symlink: false };
        }
    } catch (error) {
        log.error('Falha ao validar permissões do diretório de dados:', error.message);
    }
    return { created, adjusted: false, symlink: false };
}

module.exports = { ensureDataDir };
