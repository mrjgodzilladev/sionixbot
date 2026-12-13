// Planejamento de exclusão individual (GOV-014 Etapa L) — SOMENTE leitura.
//
// Este módulo apenas INVENTARIA e classifica os registros de um usuário em
// UMA guild. Não há nenhuma função de aplicação/destruição aqui: o motor
// destrutivo vive fora do pacote de produção (scripts/, usado só por testes
// com fixtures sintéticas). A aplicação em produção permanece bloqueada por
// desenho nesta etapa (SB-PRIVACY-001).
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Database } = require('./sqlite-adapter');
const { schemaVersion, APP_ID } = require('./store');
const { acquireInstanceLock, lockRefusalError } = require('./instance-lock');

const ID_RE = /^\d{17,20}$/;

// Categorias avaliadas por contagem. `action` é a CLASSIFICAÇÃO do plano:
// delete (próprio do titular), anonymize (desvincular preservando o registro
// de terceiros), retain-review (não tocar sem revisão), manual (outbox),
// external (fora do alcance local). Nenhuma ação é executada por este módulo.
const CATEGORIES = [
    { id: 'warns.target', label: 'Avisos recebidos (warns como alvo)', action: 'delete', sql: "SELECT count(*) c FROM warns WHERE guild_id=? AND user_id=?" },
    { id: 'warns.moderator', label: 'Avisos aplicados como moderador', action: 'anonymize', sql: "SELECT count(*) c FROM warns WHERE guild_id=? AND moderator_id=?" },
    { id: 'stats.target', label: 'Histórico de moderação como alvo', action: 'anonymize', sql: "SELECT count(*) c FROM stats_mod WHERE guild_id=? AND alvo_id=?" },
    { id: 'stats.moderator', label: 'Histórico como moderador', action: 'anonymize', sql: "SELECT count(*) c FROM stats_mod WHERE guild_id=? AND moderator_id=?" },
    { id: 'tickets.owner', label: 'Tickets abertos pelo usuário (registro local)', action: 'delete', sql: "SELECT count(*) c FROM tickets WHERE guild_id=? AND user_id=?" },
    { id: 'tickets.closedBy', label: 'Tickets fechados por ele (closed_by)', action: 'anonymize', sql: "SELECT count(*) c FROM tickets WHERE guild_id=? AND closed_by=?" },
    { id: 'tempbans.user', label: 'Tempbans registrados (legado ou atuais)', action: 'retain-review', sql: "SELECT count(*) c FROM tempbans WHERE guild_id=? AND user_id=?" },
    { id: 'afk.user', label: 'Status AFK', action: 'delete', sql: "SELECT count(*) c FROM afk WHERE guild_id=? AND user_id=?" },
    { id: 'suggestions.author', label: 'Sugestões de autoria dele (conteúdo redigido e autoria desvinculada; votos de terceiros preservados)', action: 'anonymize', sql: "SELECT count(*) c FROM suggestions WHERE guild_id=? AND author_id=?" },
    { id: 'suggestionVotes.user', label: 'Votos em sugestões', action: 'delete', sql: "SELECT count(*) c FROM suggestion_votes v JOIN suggestions s ON s.id=v.suggestion_id WHERE s.guild_id=? AND v.user_id=?" },
    { id: 'pollVotes.user', label: 'Votos em enquetes', action: 'delete', sql: "SELECT count(*) c FROM poll_votes v JOIN polls p ON p.id=v.poll_id WHERE p.guild_id=? AND v.user_id=?" },
    { id: 'giveaways.host', label: 'Sorteios hospedados por ele (registro compartilhado)', action: 'retain-review', sql: "SELECT count(*) c FROM giveaways WHERE guild_id=? AND host_id=?" },
    { id: 'giveawayEntries.user', label: 'Participações em sorteios', action: 'delete', sql: "SELECT count(*) c FROM giveaway_entries e JOIN giveaways g ON g.id=e.giveaway_id WHERE g.guild_id=? AND e.user_id=?" },
    { id: 'reminders.user', label: 'Lembretes legados (tabela reminders, retida pela migração v2)', action: 'delete', sql: "SELECT count(*) c FROM reminders WHERE guild_id=? AND user_id=?", needsReminders: true },
    { id: 'jobs.pendingUser', label: 'Jobs pendentes/em execução do usuário', action: 'retain-review', sql: "SELECT count(*) c FROM jobs WHERE guild_id=? AND status IN ('pending','running') AND json_valid(payload) AND json_extract(payload,'$.userId')=?", needsJobs: true },
    { id: 'jobs.terminalUser', label: 'Jobs terminais do usuário (histórico operacional)', action: 'retain-review', sql: "SELECT count(*) c FROM jobs WHERE guild_id=? AND status IN ('done','failed','cancelled') AND json_valid(payload) AND json_extract(payload,'$.userId')=?", needsJobs: true },
];

function collectCategoryCounts(db, guildId, userId) {
    const counts = {};
    const hasJobs = !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='jobs'").get();
    const hasReminders = !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='reminders'").get();
    for (const cat of CATEGORIES) {
        // Bancos pré-v2 (legado 2.1.0) não têm tabela jobs por definição: 0.
        if (cat.needsJobs && !hasJobs) { counts[cat.id] = 0; continue; }
        if (cat.needsReminders && !hasReminders) { counts[cat.id] = 0; continue; }
        counts[cat.id] = db.prepare(cat.sql).get(guildId, userId).c;
    }
    // Votos recebidos nas sugestões DELE (apagadas junto na aplicação futura):
    counts['suggestions.receivedVotes'] = db.prepare(
        'SELECT count(*) c FROM suggestion_votes v JOIN suggestions s ON s.id=v.suggestion_id WHERE s.guild_id=? AND s.author_id=?',
    ).get(guildId, userId).c;
    return counts;
}

function countOutboxMatches(outboxPath, guildId, userId) {
    let lines = [];
    try { lines = fs.readFileSync(outboxPath, 'utf8').split('\n').filter(Boolean); } catch { return 0; }
    let n = 0;
    for (const line of lines) {
        try {
            const e = JSON.parse(line);
            if (e.guildId === guildId && (e.targetId === userId || e.moderatorId === userId)) n++;
        } catch { /* linha ilegível: ignorada na contagem */ }
    }
    return n;
}

function fingerprintOf({ guildId, userId, userVersion, applicationId, counts }) {
    const canonical = JSON.stringify({ guildId, userId, userVersion, applicationId, counts });
    return createHash('sha256').update(canonical).digest('hex');
}

function buildErasurePlan(dbPath, { guildId, userId, outboxPath } = {}) {
    if (!ID_RE.test(String(guildId || '')) || !ID_RE.test(String(userId || ''))) {
        throw new Error('SB-PRIVACY-002 — Informe --guild e --user com IDs Discord válidos (17–20 dígitos). Nada foi lido além da validação.');
    }
    if (!fs.existsSync(dbPath)) throw new Error(`SB-PRIVACY-002 — Banco não encontrado: ${dbPath}. Nada foi criado.`);
    const dir = path.dirname(path.resolve(dbPath));
    let lock;
    try {
        lock = acquireInstanceLock(dir);
    } catch (error) {
        throw new Error(`SB-LOCK-002 — Não foi possível adquirir a exclusividade para planejar: ${error.message} Nada foi alterado.`);
    }
    if (!lock) throw lockRefusalError(dir);
    let db = null;
    try {
        db = new Database(dbPath, { readOnly: true, timeout: 0 });
        if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') {
            throw new Error('SB-DB-001 — O banco falhou na verificação de integridade; planejamento recusado.');
        }
        const userVersion = db.prepare('PRAGMA user_version').get().user_version;
        const applicationId = db.prepare('PRAGMA application_id').get().application_id;
        if (userVersion > schemaVersion) {
            throw new Error('SB-DB-002 — Schema mais novo que este código; planejamento recusado até atualizar.');
        }
        if (applicationId !== 0 && applicationId !== APP_ID) {
            throw new Error('SB-PRIVACY-002 — Este banco não pertence ao SionixBot (application_id divergente); planejamento recusado.');
        }
        const counts = collectCategoryCounts(db, guildId, userId);
        const outbox = outboxPath || path.join(dir, 'audit-outbox.jsonl');
        const outboxMatches = countOutboxMatches(outbox, guildId, userId);
        const categories = CATEGORIES.map(cat => ({
            id: cat.id, label: cat.label, action: cat.action, count: counts[cat.id],
        }));
        categories.push({ id: 'suggestions.receivedVotes', label: 'Votos recebidos nas sugestões dele (preservados com o registro compartilhado)', action: 'retain-review', count: counts['suggestions.receivedVotes'] });
        categories.push({ id: 'outbox.matches', label: 'Entradas no outbox de auditoria (não tocadas sem reconciliação)', action: 'manual', count: outboxMatches });
        categories.push({ id: 'discord.external', label: 'Conteúdo/ações no Discord (mensagens, canais, bans)', action: 'external', count: null });
        const impediments = categories.filter(c => c.action === 'retain-review' && c.count > 0).map(c => c.id);
        return {
            tool: 'sionixbot-privacy-plan',
            version: 1,
            mode: 'dry-run (somente planejamento — nenhuma alteração executada)',
            scope: { guildId, userId },
            database: { userVersion, applicationId },
            categories,
            impediments,
            fingerprint: fingerprintOf({ guildId, userId, userVersion, applicationId, counts }),
            limits: [
                'O planejamento pode criar o arquivo de lock operacional (.sionix.lock.db) e arquivos WAL/SHM transitórios no diretório; o banco principal não é alterado.',
                'Backups anteriores NÃO são alterados por uma exclusão futura; restaurar um backup reintroduz os dados.',
                'Dados no Discord (canais, mensagens, bans) estão fora do alcance local.',
                'A aplicação desta ferramenta em produção permanece bloqueada nesta etapa (SB-PRIVACY-001).',
            ],
        };
    } finally {
        try { db?.close(); } catch { /* já fechado */ }
        lock.release();
    }
}

module.exports = { buildErasurePlan, collectCategoryCounts, fingerprintOf, countOutboxMatches, CATEGORIES };
