// Adaptador único de acesso a node:sqlite.
//
// As linhas LTS do Node expõem a classe síncrona com nomes diferentes:
// `DatabaseSync` (22/24) e `Database` (26, com DatabaseSync como alias).
// Centralizar aqui evita condicionais espalhados e garante falha clara
// em runtimes sem nenhuma das duas APIs (sem fallback silencioso).
const sqlite = require('node:sqlite');

const Database = sqlite.Database ?? sqlite.DatabaseSync;
if (typeof Database !== 'function') {
    throw new Error('node:sqlite sem Database/DatabaseSync neste Node.js. Use Node 22.18+, 24 ou 26 (veja README).');
}
if (typeof sqlite.backup !== 'function') {
    throw new Error('node:sqlite sem a API de backup neste Node.js. Use Node 22.18+, 24 ou 26 (veja README).');
}

module.exports = {
    Database,
    DatabaseSync: sqlite.DatabaseSync ?? Database,
    backup: sqlite.backup,
};
