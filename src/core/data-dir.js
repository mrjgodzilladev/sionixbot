const fs = require('node:fs');
const path = require('node:path');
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

// Resolve o diretório de dados efetivo.
// - DATA_DIR ausente: comportamento histórico (<raiz>/data).
// - DATA_DIR definido mas vazio/em branco: ERRO explícito (nunca cai para o
//   padrão em silêncio — um DATA_DIR vazio é quase sempre engano do operador).
// - Caminho relativo: resolvido contra a RAIZ do projeto (nunca contra o cwd,
//   para o resultado não depender de onde o processo foi lançado).
// - Caminho absoluto: usado como está (normalizado).
function resolveDataDir(env = process.env, rootDir) {
    const raw = env.DATA_DIR;
    if (raw === undefined) return { dir: path.join(rootDir, 'data'), explicit: false };
    if (typeof raw !== 'string' || raw.trim() === '') {
        return { error: 'DATA_DIR está definido mas vazio. Remova a variável ou informe um caminho válido.' };
    }
    let dir = path.isAbsolute(raw) ? path.normalize(raw) : path.resolve(rootDir, raw);
    if (dir.length > 1 && dir.endsWith(path.sep)) dir = dir.slice(0, -1);
    return { dir, explicit: true };
}

// Guarda anti-banco-vazio (V4-R03): com DATA_DIR explícito apontando para um
// local sem banco utilizável, NÃO criar um banco novo em silêncio se já existe
// um banco no local padrão — isso mascara volume não montado / DATA_DIR errado
// como se fosse instalação nova. Instalação nova intencional usa
// SIONIX_ALLOW_EMPTY_DATA_DIR=1. Sem banco legado em lugar nenhum, abrir novo
// é o primeiro boot legítimo. statDb injetável p/ testes puros.
function assessDataDir({ dir, explicit, allowEmpty, defaultDbPath, statDb }) {
    if (!explicit) return { action: 'open' };
    const targetDbPath = path.join(dir, 'sionix.db');
    if (path.resolve(targetDbPath) === path.resolve(defaultDbPath)) return { action: 'open' };
    const target = statDb(targetDbPath);
    if (target.exists && target.size > 0) return { action: 'open', targetDbPath };
    const legacy = statDb(defaultDbPath);
    if (legacy.exists && legacy.size > 0 && !allowEmpty) {
        return { action: 'refuse', targetDbPath, defaultDbPath, reason: 'target-missing-legacy-present' };
    }
    return { action: 'open', fresh: true, targetDbPath };
}

function statDbFile(file) {
    try {
        const stat = fs.statSync(file);
        return { exists: stat.isFile(), size: stat.size };
    } catch {
        return { exists: false, size: 0 };
    }
}

// Caminho do outbox de auditoria: AUDIT_OUTBOX_PATH explícito tem precedência
// (semântica histórica preservada); sem ele, o outbox mora no MESMO diretório
// de dados efetivo (nunca separar banco e outbox por acidente).
function resolveOutboxPath(env = process.env, rootDir) {
    if (env.AUDIT_OUTBOX_PATH) return env.AUDIT_OUTBOX_PATH;
    const resolved = resolveDataDir(env, rootDir);
    const base = resolved.error ? path.join(rootDir, 'data') : resolved.dir;
    return path.join(base, 'audit-outbox.jsonl');
}

module.exports = { ensureDataDir, resolveDataDir, assessDataDir, statDbFile, resolveOutboxPath };
