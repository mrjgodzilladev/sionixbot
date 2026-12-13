const { Database } = require('./sqlite-adapter');
const log = require('./logger');

// application_id do cabeçalho SQLite: 'SONI' (0x534F4E49). Bancos legados
// anteriores a esta estampa têm application_id = 0 e são aceitos na restauração.
const APP_ID = 1397965641;

const migrations = [
    `
    CREATE TABLE IF NOT EXISTS role_panels (guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, message_id TEXT NOT NULL, role_id TEXT NOT NULL, PRIMARY KEY (guild_id, message_id));
    CREATE TABLE IF NOT EXISTS warns (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, user_id TEXT, moderator_id TEXT, reason TEXT, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS giveaways (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, channel_id TEXT, message_id TEXT UNIQUE, prize TEXT, winners INTEGER, ends_at INTEGER, ended INTEGER DEFAULT 0, host_id TEXT);
    CREATE TABLE IF NOT EXISTS giveaway_entries (giveaway_id INTEGER, user_id TEXT, PRIMARY KEY (giveaway_id, user_id));
    CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, channel_id TEXT UNIQUE, user_id TEXT, category TEXT, status TEXT DEFAULT 'aberto', created_at INTEGER, closed_at INTEGER, closed_by TEXT, close_reason TEXT);
    CREATE TABLE IF NOT EXISTS afk (guild_id TEXT, user_id TEXT, reason TEXT, since INTEGER, PRIMARY KEY (guild_id, user_id));
    CREATE TABLE IF NOT EXISTS reminders (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, channel_id TEXT, guild_id TEXT, mensagem TEXT, expires_at INTEGER);
    CREATE TABLE IF NOT EXISTS suggestions (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, channel_id TEXT, message_id TEXT UNIQUE, author_id TEXT, content TEXT, anonymous INTEGER, upvotes INTEGER DEFAULT 0, downvotes INTEGER DEFAULT 0, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS suggestion_votes (suggestion_id INTEGER, user_id TEXT, vote TEXT, PRIMARY KEY (suggestion_id, user_id));
    CREATE TABLE IF NOT EXISTS tempbans (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, user_id TEXT, moderator_id TEXT, reason TEXT, unban_at INTEGER);
    CREATE TABLE IF NOT EXISTS stats_mod (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, moderator_id TEXT, alvo_id TEXT, acao TEXT, motivo TEXT, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS polls (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT, channel_id TEXT, message_id TEXT UNIQUE, question TEXT, options TEXT, created_at INTEGER);
    CREATE TABLE IF NOT EXISTS poll_votes (poll_id INTEGER, user_id TEXT, option_index INTEGER, PRIMARY KEY (poll_id, user_id));
    `,
    `
    ALTER TABLE giveaways ADD COLUMN draw_seed TEXT;
    CREATE TABLE jobs (
        id TEXT PRIMARY KEY NOT NULL,
        guild_id TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('reminder','tempban','giveaway')),
        payload TEXT NOT NULL CHECK (json_valid(payload)),
        status TEXT NOT NULL CHECK (status IN ('pending','running','done','cancelled','failed')),
        due_at INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
        lease_until INTEGER,
        outcome TEXT
    );
    CREATE INDEX jobs_due ON jobs (due_at, id) WHERE status = 'pending';
    CREATE INDEX jobs_lease ON jobs (lease_until) WHERE status = 'running';
    INSERT INTO jobs (id, guild_id, kind, payload, status, due_at)
      SELECT 'legacy-reminder:' || id, guild_id, 'reminder',
             json_object('userId', user_id, 'message', mensagem), 'pending', expires_at
      FROM reminders WHERE guild_id IS NOT NULL AND user_id IS NOT NULL AND expires_at IS NOT NULL;
    INSERT INTO jobs (id, guild_id, kind, payload, status, due_at)
      SELECT 'legacy-giveaway:' || id, guild_id, 'giveaway',
             json_object('channelId', channel_id, 'messageId', message_id), 'pending', ends_at
      FROM giveaways WHERE ended = 0 AND guild_id IS NOT NULL AND ends_at IS NOT NULL;
    `,
    `
    CREATE TABLE guild_settings (
        guild_id TEXT PRIMARY KEY NOT NULL,
        settings TEXT NOT NULL CHECK (json_valid(settings) AND length(settings) <= 32768)
    );
    CREATE INDEX warns_guild_user ON warns (guild_id,user_id,created_at DESC);
    CREATE INDEX history_guild_target ON stats_mod (guild_id,alvo_id,created_at DESC);
    CREATE INDEX tickets_guild_owner ON tickets (guild_id,user_id) WHERE status='aberto';
    `,
    `
    ALTER TABLE role_panels ADD COLUMN approval TEXT;
    ALTER TABLE guild_settings ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
    CREATE INDEX jobs_guild_due ON jobs (guild_id, due_at DESC, id DESC);
    CREATE INDEX tickets_guild_id ON tickets (guild_id, id DESC);
    CREATE INDEX moderation_guild_id ON stats_mod (guild_id, id DESC);
    `,
    `
    UPDATE tickets SET status='fechado', closed_at=COALESCE(closed_at, created_at),
        close_reason='Registro duplicado reconciliado automaticamente'
        WHERE status='aberto' AND EXISTS (
            SELECT 1 FROM tickets other
            WHERE other.guild_id IS tickets.guild_id AND other.user_id IS tickets.user_id
              AND other.status='aberto' AND other.id < tickets.id);
    CREATE UNIQUE INDEX tickets_one_open_per_user ON tickets (guild_id, user_id) WHERE status='aberto';
    `,
    `
    ALTER TABLE stats_mod ADD COLUMN op_id TEXT;
    CREATE UNIQUE INDEX stats_mod_op_id ON stats_mod (op_id) WHERE op_id IS NOT NULL;
    `,
    `
    CREATE TABLE IF NOT EXISTS lock_state (
        guild_id TEXT NOT NULL, channel_id TEXT NOT NULL, previous TEXT NOT NULL,
        PRIMARY KEY (guild_id, channel_id)
    );
    `,
];

const CAPACITY_TABLES = ['warns', 'giveaways', 'giveaway_entries', 'tickets', 'afk', 'reminders',
    'suggestions', 'suggestion_votes', 'tempbans', 'stats_mod', 'polls', 'poll_votes',
    'role_panels', 'guild_settings', 'jobs'];

// Inventário de capacidade: contagens por tabela + tamanho lógico do arquivo.
// Nomes vêm de lista fixa (nunca de entrada externa) e nenhum valor é lido.
function capacityReport(db) {
    const { page_count: pages } = db.prepare('PRAGMA page_count').get();
    const { page_size: pageSize } = db.prepare('PRAGMA page_size').get();
    const existing = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r => r.name));
    const tables = CAPACITY_TABLES
        .filter(name => existing.has(name))
        .map(name => ({ table: name, rows: db.prepare(`SELECT count(*) AS c FROM "${name}"`).get().c }))
        .sort((a, b) => b.rows - a.rows);
    return {
        bytes: pages * pageSize,
        pages,
        pageSize,
        totalRows: tables.reduce((sum, t) => sum + t.rows, 0),
        tables,
    };
}

let leaseFailureHandler = null;
function setLeaseFailureHandler(fn) { leaseFailureHandler = fn; }

function transaction(db, operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
        const result = operation();
        db.exec('COMMIT');
        return result;
    } catch (error) {
        db.exec('ROLLBACK');
        throw error;
    }
}

function createStore(filename) {
    const db = new Database(filename, { timeout: 500 });
    try {
        const check = db.prepare('PRAGMA quick_check(1)').get();
        if (check.quick_check !== 'ok') throw new Error('A verificação de integridade SQLite falhou.');
        const { page_size: pageSize } = db.prepare('PRAGMA page_size').get();
        const maxPages = Math.floor(256 * 1024 * 1024 / pageSize);
        const { page_count: pageCount } = db.prepare('PRAGMA page_count').get();
        if (pageCount > maxPages) throw new Error('Banco SQLite acima de 256 MiB.');
        // APP_ID estampa a identidade da aplicação no cabeçalho (usado pela
        // validação de restauração). foreign_keys está ligado mesmo sem FKs
        // declaradas hoje: sem efeito atual, correto se FKs forem adicionadas.
        db.exec(`PRAGMA max_page_count = ${maxPages}; PRAGMA journal_mode = WAL; PRAGMA journal_size_limit = 8388608; PRAGMA foreign_keys = ON; PRAGMA application_id = ${APP_ID};`);
        transaction(db, () => {
            const { user_version: version } = db.prepare('PRAGMA user_version').get();
            if (version > migrations.length) throw new Error('Versão de banco SQLite incompatível.');
            for (let i = version; i < migrations.length; i++) {
                db.exec(migrations[i]);
                db.exec(`PRAGMA user_version = ${i + 1}`);
            }
        });
    } catch (error) {
        db.close();
        throw error;
    }

    return {
        raw: db,
        getCapacity: () => capacityReport(db),
        // Integridade relacional (somente leitura): o schema não declara FKs;
        // órfãos só surgem por corrupção/escrita externa. Contagens permitem
        // detectar divergências incluindo linhas legadas sem guild.
        getIntegrityReport: () => {
            const count = (sql) => db.prepare(sql).get().c;
            const report = {
                entriesWithoutGiveaway: count('SELECT count(*) AS c FROM giveaway_entries e LEFT JOIN giveaways g ON g.id=e.giveaway_id WHERE g.id IS NULL'),
                suggestionVotesWithoutSuggestion: count('SELECT count(*) AS c FROM suggestion_votes v LEFT JOIN suggestions s ON s.id=v.suggestion_id WHERE s.id IS NULL'),
                pollVotesWithoutPoll: count('SELECT count(*) AS c FROM poll_votes v LEFT JOIN polls p ON p.id=v.poll_id WHERE p.id IS NULL'),
                warnsWithoutGuild: count('SELECT count(*) AS c FROM warns WHERE guild_id IS NULL'),
                statsWithoutGuild: count('SELECT count(*) AS c FROM stats_mod WHERE guild_id IS NULL'),
                ticketsWithoutGuild: count('SELECT count(*) AS c FROM tickets WHERE guild_id IS NULL'),
                suspendedRolePanels: count('SELECT count(*) AS c FROM role_panels WHERE approval IS NULL'),
            };
            report.totalOrphans = report.entriesWithoutGiveaway + report.suggestionVotesWithoutSuggestion
                + report.pollVotesWithoutPoll + report.warnsWithoutGuild + report.statsWithoutGuild + report.ticketsWithoutGuild;
            return report;
        },
        getSettings: (guild) => db.prepare('SELECT settings FROM guild_settings WHERE guild_id=?').get(guild)?.settings,
        getSettingsSnapshot: (guild) =>
            db.prepare('SELECT settings, revision FROM guild_settings WHERE guild_id=?').get(guild),
        putSettings: (guild, settings) => db.prepare(`INSERT INTO guild_settings (guild_id,settings) VALUES (?,?)
            ON CONFLICT(guild_id) DO UPDATE SET settings=excluded.settings,revision=revision+1`).run(guild, JSON.stringify(settings)),
        replaceSettings: (guild, revision, settings) => revision === 0
            ? db.prepare('INSERT OR IGNORE INTO guild_settings (guild_id, settings) VALUES (?,?)')
                .run(guild, JSON.stringify(settings)).changes === 1
            : db.prepare('UPDATE guild_settings SET settings=?, revision=revision+1 WHERE guild_id=? AND revision=?')
                .run(JSON.stringify(settings), guild, revision).changes === 1,
        importSettings: (guild, settings) =>
            db.prepare('INSERT OR IGNORE INTO guild_settings (guild_id,settings) VALUES (?,?)').run(guild, JSON.stringify(settings)),
        findOpenTicket: (guild, user) =>
            db.prepare("SELECT * FROM tickets WHERE guild_id=? AND user_id=? AND status='aberto'").get(guild, user),
        listOpenTickets: (guild) =>
            db.prepare("SELECT * FROM tickets WHERE guild_id=? AND status='aberto' ORDER BY id").all(guild),
        enqueueJob: (id, guild, kind, payload, at) =>
            db.prepare(`INSERT INTO jobs (id,guild_id,kind,payload,status,due_at)
                SELECT ?,?,?,?,'pending',?
                WHERE (SELECT count(*) FROM jobs WHERE status IN ('pending','running')) < 5000
                  AND (SELECT count(*) FROM jobs WHERE status IN ('pending','running') AND guild_id=?) < 500`)
                .run(id, guild, kind, JSON.stringify(payload), at, guild).changes === 1,
        claimJob: (now, lease) => {
            let dying = [];
            const claimed = transaction(db, () => {
                dying = db.prepare(`SELECT id,guild_id,kind FROM jobs WHERE status='running' AND lease_until<=? AND attempts>=5`).all(now);
                const expired = db.prepare(`UPDATE jobs SET status=CASE WHEN attempts>=5 THEN 'failed' ELSE 'pending' END,
                    outcome='lease_expired', lease_until=NULL WHERE status='running' AND lease_until<=?`).run(now);
                if (expired.changes > 0) {
                    log.error(`${expired.changes} job(s) com lease expirado foram reenfileirados (ou marcados failed após 5 tentativas) na recuperação.`);
                }
                return db.prepare(`UPDATE jobs SET status='running', attempts=attempts+1, lease_until=?
                    WHERE id=(SELECT id FROM jobs WHERE status='pending' AND due_at<=? ORDER BY due_at,id LIMIT 1)
                    RETURNING *`).get(now + lease, now);
            });
            if (dying.length) {
                try { leaseFailureHandler?.(dying); } catch { /* alerta é best-effort */ }
            }
            return claimed;
        },
        settleJob: (id, attempt, status, at, outcome) =>
            db.prepare(`UPDATE jobs SET status=?,due_at=?,outcome=?,lease_until=NULL
                WHERE id=? AND attempts=? AND status='running'`).run(status, at, outcome, id, attempt),
        cancelReminder: (guild, user, id) =>
            db.prepare(`UPDATE jobs SET status='cancelled',outcome='cancelled'
                WHERE guild_id=? AND id=? AND kind='reminder' AND status='pending'
                  AND json_extract(payload,'$.userId')=?`).run(guild, id, user),
        getJob: (id) => db.prepare('SELECT * FROM jobs WHERE id=?').get(id),
        rescheduleJob: (guild, id, at) =>
            db.prepare("UPDATE jobs SET due_at=? WHERE guild_id=? AND id=? AND status='pending'").run(at, guild, id),
        cancelJob: (guild, id) =>
            db.prepare("UPDATE jobs SET status='cancelled',outcome='cancelled' WHERE guild_id=? AND id=? AND status='pending'").run(guild, id),
        cancelPendingReminder: (guild, id) =>
            db.prepare(`UPDATE jobs SET status='cancelled',outcome='cancelled'
                WHERE guild_id=? AND id=? AND status='pending' AND kind='reminder'`).run(guild, id),
        // approval é opcional: normalizar undefined p/ NULL (Node 24 rejeita
        // binding de undefined; 26 tratava como NULL silenciosamente).
        registerRolePanel: (g, c, m, r, approval) =>
            db.prepare('INSERT INTO role_panels (guild_id,channel_id,message_id,role_id,approval) VALUES (?,?,?,?,?)')
                .run(g, c, m, r, approval ?? null),
        suspendRolePanel: (g, m, approval) =>
            db.prepare('UPDATE role_panels SET approval=NULL WHERE guild_id=? AND message_id=? AND approval=?')
                .run(g, m, approval),
        getRolePanel: (g, m) => db.prepare('SELECT * FROM role_panels WHERE guild_id=? AND message_id=?').get(g, m),
        addWarn: (g, u, m, r) => db.prepare('INSERT INTO warns (guild_id, user_id, moderator_id, reason, created_at) VALUES (?,?,?,?,?)').run(g, u, m, r, Date.now()),
        getWarns: (g, u) => db.prepare('SELECT * FROM warns WHERE guild_id=? AND user_id=? ORDER BY created_at DESC,id DESC LIMIT 10').all(g, u),
        countWarns: (g, u) => db.prepare('SELECT COUNT(*) AS c FROM warns WHERE guild_id=? AND user_id=?').get(g, u).c,
        removeWarn: (id, g) => db.prepare('DELETE FROM warns WHERE id=? AND guild_id=?').run(id, g),
        clearWarns: (g, u) => db.prepare('DELETE FROM warns WHERE guild_id=? AND user_id=?').run(g, u),
        scheduleGiveaway({ id, guildId, channelId, messageId, prize, winners, endsAt, hostId }) {
            return transaction(db, () => {
                if (!this.enqueueJob(id, guildId, 'giveaway', { channelId, messageId }, endsAt)) return false;
                db.prepare('INSERT INTO giveaways (guild_id,channel_id,message_id,prize,winners,ends_at,host_id,draw_seed) VALUES (?,?,?,?,?,?,?,?)')
                    .run(guildId, channelId, messageId, prize, winners, endsAt, hostId, id);
                return true;
            });
        },
        getGiveawayByMessage: (g, c, m) => db.prepare('SELECT * FROM giveaways WHERE guild_id=? AND channel_id=? AND message_id=?').get(g, c, m),
        enterGiveaway: (g, u) => db.prepare(`INSERT OR IGNORE INTO giveaway_entries (giveaway_id,user_id)
            SELECT ?,? WHERE (SELECT count(*) FROM giveaway_entries WHERE giveaway_id=?) < 5000`).run(g, u, g),
        hasEntry: (g, u) => !!db.prepare('SELECT 1 FROM giveaway_entries WHERE giveaway_id=? AND user_id=?').get(g, u),
        getEntries: (g) => db.prepare('SELECT user_id FROM giveaway_entries WHERE giveaway_id=?').all(g),
        endGiveaway: (g) => db.prepare('UPDATE giveaways SET ended=1 WHERE id=?').run(g),
        createTicket: (g, c, u, cat) => db.prepare('INSERT INTO tickets (guild_id,channel_id,user_id,category,created_at) VALUES (?,?,?,?,?)').run(g, c, u, cat, Date.now()),
        getTicketByChannel: (g, c) => db.prepare('SELECT * FROM tickets WHERE guild_id=? AND channel_id=?').get(g, c),
        getTicketById: (g, id) => db.prepare('SELECT * FROM tickets WHERE guild_id=? AND id=?').get(g, id),
        getLockState: (g, c) => db.prepare('SELECT * FROM lock_state WHERE guild_id=? AND channel_id=?').get(g, c),
        // INSERT OR IGNORE: o primeiro lock a gravar vence a corrida; os demais
        // nunca sobrescrevem o valor anterior original.
        claimLockState: (g, c, previous) => db.prepare('INSERT OR IGNORE INTO lock_state (guild_id,channel_id,previous) VALUES (?,?,?)').run(g, c, previous),
        setLockState: (g, c, previous) => db.prepare('INSERT OR REPLACE INTO lock_state (guild_id,channel_id,previous) VALUES (?,?,?)').run(g, c, previous),
        clearLockState: (g, c) => db.prepare('DELETE FROM lock_state WHERE guild_id=? AND channel_id=?').run(g, c),
        closeTicket: (g, c, u, r) => db.prepare("UPDATE tickets SET status='fechado', closed_at=?, closed_by=?, close_reason=? WHERE guild_id=? AND channel_id=? AND status='aberto'").run(Date.now(), u, r, g, c),
        setAfk: (g, u, r) => db.prepare('INSERT OR REPLACE INTO afk (guild_id,user_id,reason,since) VALUES (?,?,?,?)').run(g, u, r, Date.now()),
        getAfk: (g, u) => db.prepare('SELECT * FROM afk WHERE guild_id=? AND user_id=?').get(g, u),
        removeAfk: (g, u) => db.prepare('DELETE FROM afk WHERE guild_id=? AND user_id=?').run(g, u),
        createSuggestion: (g, c, m, a, co, an) => db.prepare('INSERT INTO suggestions (guild_id,channel_id,message_id,author_id,content,anonymous,created_at) VALUES (?,?,?,?,?,?,?)').run(g, c, m, a, co, an ? 1 : 0, Date.now()),
        getSuggestionByMessage: (g, c, m) => db.prepare('SELECT * FROM suggestions WHERE guild_id=? AND channel_id=? AND message_id=?').get(g, c, m),
        voteSuggestion: (id, u, v) => {
            // A "transaction" é uma forma segura de fazer várias coisas no banco de uma vez.
            // Se der erro no meio, ele desfaz tudo e não deixa nada pela metade.
            return transaction(db, () => {
                const ex = db.prepare('SELECT vote FROM suggestion_votes WHERE suggestion_id=? AND user_id=?').get(id, u);
                if (ex) {
                    db.prepare('UPDATE suggestions SET upvotes=upvotes-?, downvotes=downvotes-? WHERE id=?').run(ex.vote === 'up' ? 1 : 0, ex.vote === 'down' ? 1 : 0, id);
                    if (ex.vote === v) { db.prepare('DELETE FROM suggestion_votes WHERE suggestion_id=? AND user_id=?').run(id, u); return { removido: true }; }
                }
                db.prepare('INSERT OR REPLACE INTO suggestion_votes (suggestion_id,user_id,vote) VALUES (?,?,?)').run(id, u, v);
                db.prepare(`UPDATE suggestions SET ${v === 'up' ? 'upvotes' : 'downvotes'}=${v === 'up' ? 'upvotes' : 'downvotes'}+1 WHERE id=?`).run(id);
                return { voto: v };
            });
        },
        registrarAcao: (g, m, a, ac, mo, opId) => opId
            ? db.prepare('INSERT OR IGNORE INTO stats_mod (guild_id,moderator_id,alvo_id,acao,motivo,created_at,op_id) VALUES (?,?,?,?,?,?,?)').run(g, m, a, ac, mo, Date.now(), opId)
            : db.prepare('INSERT INTO stats_mod (guild_id,moderator_id,alvo_id,acao,motivo,created_at) VALUES (?,?,?,?,?,?)').run(g, m, a, ac, mo, Date.now()),
        getStatsModerador: (g, m, d) => db.prepare('SELECT acao, COUNT(*) AS total FROM stats_mod WHERE guild_id=? AND moderator_id=? AND created_at>=? GROUP BY acao').all(g, m, d),
        getHistoricoAlvo: (g, a) => db.prepare('SELECT * FROM stats_mod WHERE guild_id=? AND alvo_id=? ORDER BY created_at DESC,id DESC LIMIT 15').all(g, a),

        // Funções das enquetes
        createPoll: (g, c, m, q, opts) => db.prepare('INSERT INTO polls (guild_id,channel_id,message_id,question,options,created_at) VALUES (?,?,?,?,?,?)').run(g, c, m, q, JSON.stringify(opts), Date.now()),
        getPollByMessage: (g, c, m) => db.prepare('SELECT * FROM polls WHERE guild_id=? AND channel_id=? AND message_id=?').get(g, c, m),
        votePoll: (pollId, userId, optionIndex) => db.prepare('INSERT OR REPLACE INTO poll_votes (poll_id,user_id,option_index) VALUES (?,?,?)').run(pollId, userId, optionIndex),
        getPollResults: (pollId) => db.prepare('SELECT option_index, COUNT(*) as count FROM poll_votes WHERE poll_id=? GROUP BY option_index').all(pollId),
        getUserPollVote: (pollId, userId) => db.prepare('SELECT option_index FROM poll_votes WHERE poll_id=? AND user_id=?').get(pollId, userId)
    };
}

module.exports = { createStore, schemaVersion: migrations.length, capacityReport, APP_ID, setLeaseFailureHandler };
