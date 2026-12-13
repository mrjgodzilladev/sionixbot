// Exclusividade operacional por instalação (GOV-014, V4-014-02).
//
// Mecanismo: conexão SQLite dedicada a um banco de lock vazio
// (<DATA_DIR>/.sionix.lock.db) mantendo BEGIN EXCLUSIVE aberta durante toda
// a vida do processo. O SQLite resolve a disputa no kernel (POSIX fcntl /
// LockFileEx) — vale entre processos e containers que compartilham o mesmo
// volume, dispensa PID/arquivo-PID (imune a reuso de PID e namespaces) e é
// liberada automaticamente se o processo morrer (SIGKILL incluso), sem
// arquivos residuais para limpar. Crash não deixa lock preso.
//
// Limites honestos: locks do SQLite sobre filesystem de rede são frágeis
// (documentado); duas instalações com DATA_DIRs diferentes NÃO se excluem
// (inclusive com o mesmo token Discord); escritor externo não cooperativo
// ignora este lock — por isso o Doctor mantém suas próprias verificações.
// Renomear/substituir o arquivo detido por fora divide o domínio (o novo
// arquivo pode ser adquirido por outro processo enquanto o antigo segue
// detido pelo inode renomeado): isso exige intervenção deliberada de quem
// já controla o diretório — documentado, nunca monitorado por polling.
// Nenhuma dependência nova: usa o node:sqlite já adotado.
//
// Propriedade: a posse real é a transação aberta. A linha (pid/instante)
// gravada dentro dela é descartada pelo ROLLBACK do release — nunca é
// prova legível por terceiros; serve só como rastro de escrita da aquisição.
const fs = require('node:fs');
const path = require('node:path');
const { Database } = require('./sqlite-adapter');

const LOCK_FILE = '.sionix.lock.db';

function lockDbPath(dataDir) {
    return path.join(dataDir, LOCK_FILE);
}

function isBusyError(error) {
    return /database is locked|database table is locked|SQLITE_BUSY/i.test(String(error?.message || error)) || error?.code === 'ERR_SQLITE_ERROR' && /locked/i.test(String(error?.message || ''));
}

// Classificação dos erros de aquisição (V4-014C-01): só 'busy' significa
// "outra instância detém". Corrompido/IO são falhas distintas e devem ser
// reportadas como tal — nunca tratadas como posse de outro processo.
function classifyLockError(error) {
    const msg = String(error?.message || error || '');
    if (isBusyError(error) || /SQLITE_LOCKED/i.test(msg)) return 'busy';
    if (/file is not a database|database disk image is malformed|not a database/i.test(msg)) return 'corrupt';
    if (/readonly|permission|EACCES|EPERM|ENOENT|ENOSPC|no space/i.test(msg) || error?.code === 'ERR_SQLITE_ERROR' && /unable to open/i.test(msg)) return 'io';
    return 'io';
}

// Tenta adquirir a exclusividade (não-bloqueante). Retorna handle com
// release() idempotente, ou null se outra instância já a detém.
// Lança em erros reais de E/S/configuração (nunca engole em silêncio).
function acquireInstanceLock(dataDir) {
    const dbPath = lockDbPath(dataDir);
    let db = null;
    try {
        db = new Database(dbPath, { timeout: 0 });
        db.exec('CREATE TABLE IF NOT EXISTS instance_lock (id INTEGER PRIMARY KEY CHECK (id = 1), pid INTEGER NOT NULL, acquired_at INTEGER NOT NULL)');
        db.exec('BEGIN EXCLUSIVE');
        db.prepare('INSERT OR REPLACE INTO instance_lock (id, pid, acquired_at) VALUES (1, ?, ?)').run(process.pid, Date.now());
    } catch (error) {
        try { db?.close(); } catch { /* nada a fechar */ }
        if (isBusyError(error)) return null;
        throw error;
    }
    let released = false;
    return {
        path: dbPath,
        release() {
            if (released) return;
            released = true;
            try { db.exec('ROLLBACK'); } catch { /* transação já encerrada */ }
            try { db.close(); } catch { /* já fechado */ }
        },
    };
}

// Sonda sem criar nada quando o arquivo de lock não existe.
function probeInstanceLock(dataDir) {
    if (!fs.existsSync(lockDbPath(dataDir))) return 'absent';
    const handle = acquireInstanceLock(dataDir);
    if (!handle) return 'held';
    handle.release();
    return 'free';
}

function lockRefusalError(dataDir) {
    return new Error(
        `SB-LOCK-001 — Outra instância está utilizando este diretório de dados (${dataDir}). ` +
        'O bot não foi iniciado para evitar operações duplicadas. Encerre a outra instância corretamente (Ctrl+C/SIGTERM) e tente de novo; ' +
        'se não houver outra instância, rode `npm run doctor`. Nenhum dado operacional foi alterado por esta tentativa.',
    );
}

module.exports = { acquireInstanceLock, probeInstanceLock, lockDbPath, lockRefusalError, classifyLockError, LOCK_FILE };
