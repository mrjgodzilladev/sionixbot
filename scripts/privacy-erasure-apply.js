// MOTOR DE APLICAÇÃO DE EXCLUSÃO — SOMENTE PARA TESTES COM FIXTURES.
// GOV-014 Etapa L §16.6: este arquivo NÃO entra no pacote de produção
// (scripts/ fica fora da allowlist do builder) e nenhum entrypoint em src/
// o importa. Ele existe para provar, sobre bancos sintéticos criados pelo
// harness de teste, a semântica transacional de delete/anonymize — com
// revalidação de fingerprint dentro da transação e recusa de stale plans.
// Não é uma proteção contra quem deliberadamente modifica o código-fonte;
// é a separação estrutural que impede ativação acidental pela CLI oficial.
const fs = require('node:fs');
const path = require('node:path');
const { Database } = require('../dist/core/sqlite-adapter');
const { collectCategoryCounts, fingerprintOf, CATEGORIES } = require('../dist/core/privacy-plan');
const { acquireInstanceLock, lockRefusalError } = require('../dist/core/instance-lock');
const { schemaVersion, APP_ID } = require('../dist/core/store');

const REPO_DEFAULT_DB = path.resolve(__dirname, '..', 'data', 'sionix.db');
const ANON = 'anonimizado';

function currentFingerprint(db, plan) {
    const userVersion = db.prepare('PRAGMA user_version').get().user_version;
    const applicationId = db.prepare('PRAGMA application_id').get().application_id;
    const counts = collectCategoryCounts(db, plan.scope.guildId, plan.scope.userId);
    return { fingerprint: fingerprintOf({ guildId: plan.scope.guildId, userId: plan.scope.userId, userVersion, applicationId, counts }), counts };
}

function deleteCountsZero(counts) {
    return CATEGORIES.filter(c => c.action === 'delete')
        .every(c => counts[c.id] === 0) && counts['suggestions.receivedVotes'] === 0;
}

// Aplica o plano SOMENTE se o estado atual ainda corresponder ao planejado.
// NOTA (V4): este motor NÃO recusa planos com impedimentos (jobs pendentes
// etc.) de propósito — ele prova delete/anonymize em fixture. Reusá-lo como
// base de aplicação real exigiria recusar impediments>0 e deliberação própria.
// Transacional para as alterações SQLite; outbox/backups/Discord ficam fora
// da transação por desenho (documentado no relatório da etapa).
// Pertencimento ao registro é obrigatório; o HASH confere o nascimento, mas
// o estado pós-aplicação legítimo (alreadyApplied) também é aceito na
// revalidação transacional — divergência fora desses dois casos recusa.
function registryEntry(registryPath, realTarget) {
    if (!registryPath) throw new Error('Recusado: registro de fixtures do harness é obrigatório (registryPath).');
    let registry;
    try { registry = JSON.parse(fs.readFileSync(registryPath, 'utf8')); }
    catch { throw new Error('Recusado: registro de fixtures ilegível ou ausente.'); }
    const entry = (registry.files || []).find(f => path.resolve(f.path) === realTarget);
    if (!entry) throw new Error('Recusado: banco fora do registro de fixtures do harness.');
    return entry;
}
function fileSha256(file) {
    const { createHash } = require('node:crypto');
    return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function applyErasurePlan(dbPath, plan, { failAfter = Infinity, registryPath = null } = {}) {
    if (!plan || plan.tool !== 'sionixbot-privacy-plan' || !plan.scope?.guildId || !plan.scope?.userId) {
        throw new Error('Plano inválido: estrutura não reconhecida. Nada foi alterado.');
    }
    const resolved = path.resolve(dbPath);
    if (!fs.existsSync(resolved)) {
        throw new Error('Recusado: banco de ensaio não existe (nada será criado).');
    }
    const realTarget = fs.realpathSync(resolved);
    const realDefault = fs.existsSync(REPO_DEFAULT_DB) ? fs.realpathSync(REPO_DEFAULT_DB) : REPO_DEFAULT_DB;
    if (realTarget === realDefault || resolved === REPO_DEFAULT_DB) {
        throw new Error('Recusado: banco padrão da instalação principal nunca é alvo do motor de ensaio.');
    }
    const entry = registryEntry(registryPath, realTarget);
    const dir = path.dirname(resolved);
    const lock = acquireInstanceLock(dir);
    if (!lock) throw lockRefusalError(dir);
    let db = null;
    let statements = 0;
    const step = (sql, ...params) => {
        statements++;
        if (statements > failAfter) throw new Error('falha injetada pelo harness (failAfter)');
        return db.prepare(sql).run(...params);
    };
    try {
        db = new Database(resolved, { timeout: 0 });
        if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') throw new Error('Banco falhou na verificação de integridade.');
        const version = db.prepare('PRAGMA user_version').get().user_version;
        const appId = db.prepare('PRAGMA application_id').get().application_id;
        if (version > schemaVersion || (appId !== 0 && appId !== APP_ID)) throw new Error('Banco incompatível com este motor de ensaio.');
        if (version < 2) throw new Error('Recusado: banco legado pré-v2 (sem jobs) não é alvo do motor de ensaio — migre uma cópia primeiro.');
        const hashAtEntry = fileSha256(realTarget); // sob o lock: janela de troca encolhe ao mínimo
        db.exec('BEGIN IMMEDIATE');
        try {
            const now = currentFingerprint(db, plan);
            if (now.fingerprint !== plan.fingerprint) {
                if (deleteCountsZero(now.counts)) {
                    db.exec('ROLLBACK');
                    return { alreadyApplied: true, deleted: 0, anonymized: 0 };
                }
                const error = new Error('Plano desatualizado (o estado mudou após o planejamento). Replaneje e tente de novo.');
                error.code = 'PLAN_STALE';
                throw error;
            }
            if (hashAtEntry !== entry.sha256) {
                // Fingerprint confere mas o arquivo nasceu diferente do registro
                // (troca de conteúdo com mesmas contagens): recusar por identidade.
                const error = new Error('Recusado: fixture divergente do registro (arquivo trocado após a criação).');
                throw error;
            }
            const { guildId: G, userId: U } = plan.scope;
            let deleted = 0;
            let anonymized = 0;
            const del = (sql, ...p) => { deleted += step(sql, ...p).changes; };
            const anon = (sql, ...p) => { anonymized += step(sql, ...p).changes; };
            // Ordem segura: votos -> registros dependentes -> registros próprios.
            {
                const his = db.prepare('SELECT id FROM suggestions WHERE guild_id=? AND author_id=?').all(G, U);
                const ownVotes = db.prepare('SELECT v.suggestion_id, v.vote FROM suggestion_votes v JOIN suggestions s ON s.id=v.suggestion_id WHERE s.guild_id=? AND v.user_id=?').all(G, U);
                for (const ownVote of ownVotes) {
                    const col = ownVote.vote === 'up' ? 'upvotes' : 'downvotes';
                    step(`UPDATE suggestions SET ${col} = CASE WHEN ${col} > 0 THEN ${col} - 1 ELSE 0 END WHERE id=?`, ownVote.suggestion_id);
                }
            }
            del('DELETE FROM suggestion_votes WHERE user_id=? AND EXISTS (SELECT 1 FROM suggestions s WHERE s.id=suggestion_votes.suggestion_id AND s.guild_id=?)', U, G);
            anon('UPDATE suggestions SET author_id=?, content=? WHERE guild_id=? AND author_id=?', ANON, '[conteúdo removido por solicitação de privacidade]', G, U);
            del('DELETE FROM poll_votes WHERE user_id=? AND EXISTS (SELECT 1 FROM polls p WHERE p.id=poll_votes.poll_id AND p.guild_id=?)', U, G);
            del('DELETE FROM giveaway_entries WHERE user_id=? AND EXISTS (SELECT 1 FROM giveaways g WHERE g.id=giveaway_entries.giveaway_id AND g.guild_id=?)', U, G);
            del('DELETE FROM warns WHERE guild_id=? AND user_id=?', G, U);
            del('DELETE FROM tickets WHERE guild_id=? AND user_id=?', G, U);
            del('DELETE FROM afk WHERE guild_id=? AND user_id=?', G, U);
            del('DELETE FROM reminders WHERE guild_id=? AND user_id=?', G, U);
            anon('UPDATE warns SET moderator_id=? WHERE guild_id=? AND moderator_id=?', ANON, G, U);
            anon('UPDATE stats_mod SET alvo_id=? WHERE guild_id=? AND alvo_id=?', ANON, G, U);
            anon('UPDATE stats_mod SET moderator_id=? WHERE guild_id=? AND moderator_id=?', ANON, G, U);
            anon('UPDATE tickets SET closed_by=? WHERE guild_id=? AND closed_by=?', ANON, G, U);
            const after = currentFingerprint(db, plan);
            if (!deleteCountsZero(after.counts)) throw new Error('Verificação pós-aplicação falhou: restaram registros deletáveis.');
            if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Falha de integridade referencial pós-aplicação.');
            db.exec('COMMIT');
            return { alreadyApplied: false, deleted, anonymized };
        } catch (error) {
            try { db.exec('ROLLBACK'); } catch { /* sem transação ativa */ }
            throw error;
        }
    } finally {
        try { db?.close(); } catch { /* já fechado */ }
        lock.release();
    }
}

module.exports = { applyErasurePlan };
