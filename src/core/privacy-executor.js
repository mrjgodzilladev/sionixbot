// Privacy Executor administrativo (GOV-017A Onda 3) — exclusão individual
// assistida, uso produtivo futuro, SOB DEMANDA e fora do runtime do bot.
//
// Separação estrutural (inalterada por esta etapa):
// - Planejamento (buildExecutorPlan): somente leitura lógica dos dados
//   operacionais (pode criar identidade de instalação/marcador de outbox —
//   metadados de coordenação documentados — nunca altera registros).
// - Aplicação (applyExecutorPlan): exige plano v2 válido + confirmação
//   deliberada (hash integral do estado) + lock operacional; deriva TODAS
//   as operações de lógica interna (nunca executa instruções vindas do
//   JSON do plano); transacional no SQLite; nunca toca outbox, backups
//   ou Discord. Não há ativação por variável de ambiente nem --force.
// - Este módulo NÃO é importado pelo bot/Studio/Discord: nenhum comando,
//   endpoint ou interação pode acioná-lo (testado em PE-34).
//
// Autorização vigente (GOV-017A §1/§10): implementação autorizada; durante
// esta etapa toda execução destrutiva ocorre exclusivamente sobre fixtures
// sintéticas. Ferramenta capaz ≠ aplicação autorizada contra dados reais.
const fs = require('node:fs');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { Database } = require('./sqlite-adapter');
const { schemaVersion, APP_ID } = require('./store');
const { acquireInstanceLock, lockRefusalError } = require('./instance-lock');
const { CATEGORIES, collectCategoryCounts, countOutboxMatches } = require('./privacy-plan');
const { getOrCreateInstallId, installIdHash, verifyOutboxOwner, ensureOutboxOwner } = require('./install-identity');

const TOOL = 'sionixbot-privacy-executor';
const PLAN_VERSION = 2;
const ANON = 'anonimizado';
const ID_RE = /^\d{17,20}$/;
const HASH_RE = /^[0-9a-f]{64}$/;

// Hash de conteúdo por categoria (PRIV-06): identidade+conteúdo das linhas
// do escopo, não apenas contagens. Resíduos que preservam contagem mas
// mudam conteúdo/identidade mudam o hash e tornam o plano desatualizado.
const ROW_QUERIES = {
    'warns.target': 'SELECT id,user_id,moderator_id,reason,created_at FROM warns WHERE guild_id=? AND user_id=? ORDER BY id',
    'warns.moderator': 'SELECT id,user_id,moderator_id,reason,created_at FROM warns WHERE guild_id=? AND moderator_id=? ORDER BY id',
    'stats.target': 'SELECT id,moderator_id,alvo_id,acao,motivo,created_at,op_id FROM stats_mod WHERE guild_id=? AND alvo_id=? ORDER BY id',
    'stats.moderator': 'SELECT id,moderator_id,alvo_id,acao,motivo,created_at,op_id FROM stats_mod WHERE guild_id=? AND moderator_id=? ORDER BY id',
    'tickets.owner': 'SELECT id,channel_id,category,status,created_at,closed_at,closed_by,close_reason FROM tickets WHERE guild_id=? AND user_id=? ORDER BY id',
    'tickets.closedBy': 'SELECT id,channel_id,category,status,created_at,closed_at,closed_by,close_reason FROM tickets WHERE guild_id=? AND closed_by=? ORDER BY id',
    'tempbans.user': 'SELECT id,moderator_id,reason,unban_at FROM tempbans WHERE guild_id=? AND user_id=? ORDER BY id',
    'afk.user': 'SELECT user_id,reason,since FROM afk WHERE guild_id=? AND user_id=? ORDER BY user_id',
    'suggestions.author': 'SELECT id,channel_id,message_id,content,anonymous,upvotes,downvotes,created_at FROM suggestions WHERE guild_id=? AND author_id=? ORDER BY id',
    'suggestionVotes.user': 'SELECT v.suggestion_id,v.user_id,v.vote FROM suggestion_votes v JOIN suggestions s ON s.id=v.suggestion_id WHERE s.guild_id=? AND v.user_id=? ORDER BY v.suggestion_id',
    'pollVotes.user': 'SELECT v.poll_id,v.user_id,v.option_index FROM poll_votes v JOIN polls p ON p.id=v.poll_id WHERE p.guild_id=? AND v.user_id=? ORDER BY v.poll_id',
    'giveaways.host': 'SELECT id,channel_id,message_id,prize,winners,ends_at,ended,draw_seed FROM giveaways WHERE guild_id=? AND host_id=? ORDER BY id',
    'giveawayEntries.user': 'SELECT e.giveaway_id,e.user_id FROM giveaway_entries e JOIN giveaways g ON g.id=e.giveaway_id WHERE g.guild_id=? AND e.user_id=? ORDER BY e.giveaway_id',
    'jobs.pendingUser': "SELECT id,kind,payload,status,due_at,attempts FROM jobs WHERE guild_id=? AND status IN ('pending','running') AND json_valid(payload) AND json_extract(payload,'$.userId')=? ORDER BY id",
    'jobs.terminalUser': "SELECT id,kind,payload,status,due_at,attempts,outcome FROM jobs WHERE guild_id=? AND status IN ('done','failed','cancelled') AND json_valid(payload) AND json_extract(payload,'$.userId')=? ORDER BY id",
    'reminders.user': 'SELECT id,channel_id,mensagem,expires_at FROM reminders WHERE guild_id=? AND user_id=? ORDER BY id',
    'jobs.pendingModerator': "SELECT id,kind,payload,status,due_at,attempts FROM jobs WHERE guild_id=? AND status IN ('pending','running') AND json_valid(payload) AND json_extract(payload,'$.moderatorId')=? ORDER BY id",
    'jobs.terminalModerator': "SELECT id,kind,payload,status,due_at,attempts,outcome FROM jobs WHERE guild_id=? AND status IN ('done','failed','cancelled') AND json_valid(payload) AND json_extract(payload,'$.moderatorId')=? ORDER BY id",
    'suggestions.receivedVotes': 'SELECT v.suggestion_id,v.user_id,v.vote FROM suggestion_votes v JOIN suggestions s ON s.id=v.suggestion_id WHERE s.guild_id=? AND s.author_id=? ORDER BY v.suggestion_id,v.user_id',
};

// Ação do EXECUTOR por categoria (derivada aqui; o plano apenas a registra
// para conferência humana — a aplicação nunca obedece ações vindas do JSON).
const EXECUTOR_ACTIONS = {
    'warns.target': 'DELETE',
    'warns.moderator': 'DEIDENTIFY_LIMITED',
    'stats.target': 'DEIDENTIFY_LIMITED',
    'stats.moderator': 'DEIDENTIFY_LIMITED',
    'tickets.owner': 'DELETE',
    'tickets.closedBy': 'DEIDENTIFY_LIMITED',
    'tempbans.user': 'BLOCKED_REVIEW',
    'afk.user': 'DELETE',
    'suggestions.author': 'DEIDENTIFY_LIMITED_REVIEW',
    'suggestionVotes.user': 'DELETE',
    'suggestions.receivedVotes': 'RETAIN_REVIEW',
    'pollVotes.user': 'DELETE',
    'giveaways.host': 'DEIDENTIFY_LIMITED_REVIEW',
    'giveawayEntries.user': 'DELETE',
    'reminders.user': 'DELETE',
    'jobs.pendingUser': 'BLOCKED_REVIEW',
    'jobs.terminalUser': 'MINIMIZE',
    'jobs.pendingModerator': 'BLOCKED_REVIEW',
    'jobs.terminalModerator': 'MINIMIZE',
    'guildSettings.guild': 'RETAIN_STRUCTURAL',
    'rolePanels.guild': 'RETAIN_STRUCTURAL',
    'outbox.matches': 'MANUAL_BLOCKING',
    'discord.external': 'EXTERNAL',
};

const BLOCKING_IDS = ['tempbans.user', 'jobs.pendingUser', 'jobs.pendingModerator'];
const PLAN_TOP_KEYS = ['tool', 'version', 'scope', 'database', 'install', 'outbox', 'categories', 'impediments', 'reviewCategories', 'stateHash', 'limits'];
const CATEGORY_KEYS = ['id', 'label', 'action', 'count', 'rowHash'];

function sha256(text) {
    return createHash('sha256').update(text).digest('hex');
}

function schemaHash(db) {
    const rows = db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name,tbl_name").all();
    return sha256(JSON.stringify(rows));
}

function categoryRowHash(db, id, guildId, userId) {
    if (id === 'guildSettings.guild') {
        const row = db.prepare('SELECT guild_id,settings,revision FROM guild_settings WHERE guild_id=?').get(guildId);
        return sha256(JSON.stringify(row || null));
    }
    if (id === 'rolePanels.guild') {
        const rows = db.prepare('SELECT channel_id,message_id,role_id,approval FROM role_panels WHERE guild_id=? ORDER BY message_id').all(guildId);
        return sha256(JSON.stringify(rows));
    }
    const sql = ROW_QUERIES[id];
    if (!sql) return sha256('[]');
    const rows = db.prepare(sql).all(guildId, userId);
    return sha256(JSON.stringify(rows));
}

function outboxSnapshot(outboxPath, guildId, userId) {
    let stat = null;
    try { stat = fs.statSync(outboxPath); } catch { /* ausente */ }
    if (!stat) return { exists: false, size: 0, sha256: null, matches: 0 };
    const bytes = fs.readFileSync(outboxPath);
    return {
        exists: true, size: bytes.length, sha256: sha256(bytes),
        matches: countOutboxMatches(outboxPath, guildId, userId),
    };
}

function computeState(db, { guildId, userId, installHash, outbox }) {
    const counts = collectCategoryCounts(db, guildId, userId);
    // Dimensão moderador em payloads de jobs (ex.: softban guarda
    // moderatorId do titular com userId do alvo): inventariada aqui para
    // bloquear/minimizar como a dimensão alvo (o planejador v1 só vê userId).
    const hasJobsTable = !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='jobs'").get();
    counts['jobs.pendingModerator'] = hasJobsTable
        ? db.prepare("SELECT count(*) c FROM jobs WHERE guild_id=? AND status IN ('pending','running') AND json_valid(payload) AND json_extract(payload,'$.moderatorId')=?").get(guildId, userId).c : 0;
    counts['jobs.terminalModerator'] = hasJobsTable
        ? db.prepare("SELECT count(*) c FROM jobs WHERE guild_id=? AND status IN ('done','failed','cancelled') AND json_valid(payload) AND json_extract(payload,'$.moderatorId')=?").get(guildId, userId).c : 0;
    const userVersion = db.prepare('PRAGMA user_version').get().user_version;
    const applicationId = db.prepare('PRAGMA application_id').get().application_id;
    const ids = [...CATEGORIES.map(c => c.id), 'suggestions.receivedVotes', 'guildSettings.guild', 'rolePanels.guild', 'jobs.pendingModerator', 'jobs.terminalModerator'];
    const rowHashes = {};
    for (const id of ids) rowHashes[id] = categoryRowHash(db, id, guildId, userId);
    // receivedVotes no plano é contagem de votos de terceiros nas sugestões
    // dele; seu hash de linha usa a própria consulta (acima).
    const canonical = JSON.stringify({
        v: PLAN_VERSION, guildId, userId, userVersion, applicationId, installHash,
        schema: schemaHash(db), rowHashes,
        outbox: { exists: outbox.exists, size: outbox.size, sha256: outbox.sha256 },
    });
    return { counts, rowHashes, userVersion, applicationId, stateHash: sha256(canonical) };
}

function structuralCounts(db, guildId) {
    const has = (name) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name);
    return {
        'guildSettings.guild': has('guild_settings') ? db.prepare('SELECT count(*) c FROM guild_settings WHERE guild_id=?').get(guildId).c : 0,
        'rolePanels.guild': has('role_panels') ? db.prepare('SELECT count(*) c FROM role_panels WHERE guild_id=?').get(guildId).c : 0,
    };
}

function currentImpediments(counts, outboxSnap, ownerState) {
    const list = [];
    for (const id of BLOCKING_IDS) if (counts[id] > 0) list.push(id);
    if (outboxSnap.matches > 0) list.push('outbox.matches');
    if (ownerState === 'mismatch' || ownerState === 'unreadable') list.push('outbox.identity');
    return list;
}

function actionableTotals(countsLike) {
    let deleteTotal = 0;
    let deidentifyTotal = 0;
    let minimizeTotal = 0;
    for (const [id, action] of Object.entries(EXECUTOR_ACTIONS)) {
        const n = countsLike[id] || 0;
        if (action === 'DELETE') deleteTotal += n;
        else if (action === 'DEIDENTIFY_LIMITED' || action === 'DEIDENTIFY_LIMITED_REVIEW') deidentifyTotal += n;
        else if (action === 'MINIMIZE') minimizeTotal += n;
    }
    return { deleteTotal, deidentifyTotal, minimizeTotal, all: deleteTotal + deidentifyTotal + minimizeTotal };
}

// Caminho canônico do banco: o domínio do lock é o diretório REAL (um
// symlink p/ o banco não pode deslocar a exclusividade p/ outro diretório).
function canonicalDbPath(dbPath) {
    const resolved = path.resolve(dbPath);
    if (!fs.existsSync(resolved)) return resolved;
    return fs.realpathSync(resolved);
}

function assertExecutorDbIdentity(db) {
    const userVersion = db.prepare('PRAGMA user_version').get().user_version;
    const applicationId = db.prepare('PRAGMA application_id').get().application_id;
    if (userVersion !== schemaVersion) {
        throw Object.assign(new Error(
            `SB-PRIVACY-002 — Schema user_version=${userVersion} divergente do suportado (${schemaVersion}) pelo executor; migre uma cópia verificada antes de qualquer exclusão assistida. Nada foi alterado.`),
            { code: 'SB-PRIVACY-002' });
    }
    if (applicationId !== APP_ID) {
        throw Object.assign(new Error('SB-PRIVACY-002 — Este banco não pertence ao SionixBot (application_id divergente); execução recusada. Nada foi alterado.'), { code: 'SB-PRIVACY-002' });
    }
    return { userVersion, applicationId };
}

function buildExecutorPlan(dbPath, { guildId, userId, outboxPath } = {}) {
    if (!ID_RE.test(String(guildId || '')) || !ID_RE.test(String(userId || ''))) {
        throw Object.assign(new Error('SB-PRIVACY-002 — Informe --guild e --user com IDs Discord válidos (17–20 dígitos). Nada foi lido além da validação.'), { code: 'SB-PRIVACY-002' });
    }
    const resolved = canonicalDbPath(dbPath);
    if (!fs.existsSync(resolved)) {
        throw Object.assign(new Error(`SB-PRIVACY-002 — Banco não encontrado: ${resolved}. Nada foi criado.`), { code: 'SB-PRIVACY-002' });
    }
    const dir = path.dirname(resolved);
    const outbox = outboxPath ? path.resolve(outboxPath) : path.join(dir, 'audit-outbox.jsonl');
    const outboxDir = path.dirname(outbox);
    let lock;
    try { lock = acquireInstanceLock(dir); } catch (error) {
        throw Object.assign(new Error(`SB-LOCK-002 — Não foi possível adquirir a exclusividade para planejar: ${error.message} Nada foi alterado.`), { code: 'SB-LOCK-002' });
    }
    if (!lock) throw lockRefusalError(dir);
    let db = null;
    try {
        const installId = getOrCreateInstallId(dir);
        const ownerBefore = verifyOutboxOwner(outboxDir, installId);
        // Planejamento não cria marcador em diretório alheio: apenas registra
        // o estado. A criação ocorre na aplicação, sob lock+guarda.
        const ownerState = ownerBefore.state === 'absent' ? 'absent' : ownerBefore.state;
        // Leitura imutável quando o WAL está limpo (sem resíduo -shm/-wal);
        // com WAL presente, a leitura normal enxerga o conteúdo do WAL.
        const walClean = (() => {
            try {
                const walSize = fs.existsSync(resolved + '-wal') ? fs.statSync(resolved + '-wal').size : 0;
                return walSize === 0 && !fs.existsSync(resolved + '-shm');
            } catch { return false; }
        })();
        db = walClean
            ? new Database(require('node:url').pathToFileURL(resolved).href + '?immutable=1', { readOnly: true, timeout: 0 })
            : new Database(resolved, { readOnly: true, timeout: 0 });
        if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') {
            throw Object.assign(new Error('SB-DB-001 — O banco falhou na verificação de integridade; planejamento recusado.'), { code: 'SB-DB-001' });
        }
        assertExecutorDbIdentity(db);
        const outboxSnap = outboxSnapshot(outbox, guildId, userId);
        const state = computeState(db, { guildId, userId, installHash: installIdHash(installId), outbox: outboxSnap });
        const structural = structuralCounts(db, guildId);
        const counts = { ...state.counts, ...structural };
        const labels = Object.fromEntries(CATEGORIES.map(c => [c.id, c.label]));
        const allIds = [...Object.keys(EXECUTOR_ACTIONS)];
        const categories = allIds.map(id => ({
            id,
            label: labels[id] || id,
            action: EXECUTOR_ACTIONS[id],
            count: id === 'discord.external' ? null : (id === 'outbox.matches' ? outboxSnap.matches : (counts[id] || 0)),
            rowHash: id === 'discord.external' || id === 'outbox.matches' ? null : state.rowHashes[id],
        }));
        const impediments = currentImpediments(counts, outboxSnap, ownerState);
        const reviewCategories = categories
            .filter(c => c.action === 'DEIDENTIFY_LIMITED_REVIEW' && c.count > 0)
            .map(c => c.id);
        return {
            tool: TOOL,
            version: PLAN_VERSION,
            scope: { guildId, userId },
            database: { userVersion: state.userVersion, applicationId: state.applicationId },
            install: { idHash: installIdHash(installId) },
            outbox: { exists: outboxSnap.exists, size: outboxSnap.size, sha256: outboxSnap.sha256, matches: outboxSnap.matches, ownerState },
            categories,
            impediments,
            reviewCategories,
            stateHash: state.stateHash,
            limits: [
                'Plano vinculado ao estado (conteúdo+contagens+schema+instalação+outbox): qualquer mudança no escopo o invalida.',
                'Backups NÃO são alterados: restaurar cópia anterior reintroduz os dados (replaneje/aplique novamente após restore).',
                'Outbox nunca é tocada: pendências do titular bloqueiam a aplicação até reconciliação pelo fluxo normal.',
                'Discord é externo: mensagens/canais/bans/publicações vivem lá e exigem ações do operador nas ferramentas do Discord.',
                'Exclusão lógica ≠ apagamento físico irrecuperável (páginas livres, WAL, snapshots e backups podem reter bytes).',
                'Esta ferramenta é administrativa, offline e sob demanda; o bot/Studio/Discord não a acionam.',
            ],
        };
    } finally {
        try { db?.close(); } catch { /* já fechado */ }
        lock.release();
    }
}

function validatePlanShape(plan) {
    const refuse = (msg) => { throw Object.assign(new Error(`SB-PRIVACY-003 — ${msg} Nada foi alterado.`), { code: 'SB-PRIVACY-003' }); };
    if (!plan || typeof plan !== 'object' || Array.isArray(plan)) refuse('Plano inválido: estrutura não reconhecida.');
    for (const key of Object.keys(plan)) if (!PLAN_TOP_KEYS.includes(key)) refuse(`Campo desconhecido no plano: ${key}.`);
    if (plan.tool !== TOOL || plan.version !== PLAN_VERSION) refuse('Plano de outra ferramenta/versão.');
    if (!plan.scope || !ID_RE.test(String(plan.scope.guildId || '')) || !ID_RE.test(String(plan.scope.userId || ''))) refuse('Escopo do plano inválido.');
    if (!HASH_RE.test(String(plan.stateHash || ''))) refuse('stateHash do plano inválido.');
    if (!Array.isArray(plan.categories) || !plan.categories.length) refuse('Categorias do plano ausentes.');
    const seen = new Set();
    for (const cat of plan.categories) {
        if (!cat || typeof cat !== 'object') refuse('Categoria inválida no plano.');
        for (const key of Object.keys(cat)) if (!CATEGORY_KEYS.includes(key)) refuse(`Campo desconhecido em categoria do plano: ${key}.`);
        if (!(cat.id in EXECUTOR_ACTIONS)) refuse(`Categoria desconhecida no plano: ${String(cat.id)}.`);
        if (seen.has(cat.id)) refuse(`Categoria duplicada no plano: ${cat.id}.`);
        seen.add(cat.id);
        // O plano nunca dita comportamento: ação registrada deve ser a
        // interna; categorias sem hash obrigatório são só external/manual.
        if (cat.action !== EXECUTOR_ACTIONS[cat.id]) refuse(`Ação divergente da política interna na categoria ${cat.id}.`);
        if (!['EXTERNAL', 'MANUAL_BLOCKING'].includes(EXECUTOR_ACTIONS[cat.id]) && !HASH_RE.test(String(cat.rowHash || ''))) {
            refuse(`Hash de conteúdo ausente/inválido na categoria ${cat.id}.`);
        }
    }
    const expected = Object.keys(EXECUTOR_ACTIONS);
    if (seen.size !== expected.length || expected.some(id => !seen.has(id))) {
        refuse('Conjunto de categorias incompleto ou divergente do plano v2 íntegro.');
    }
    return plan.scope;
}

// Aplica o plano SOMENTE se o estado atual ainda corresponder ao planejado.
// Retorna recibo minimizado; recusas de validação lançam Error com .code;
// falha durante a transação retorna FAILED_ROLLED_BACK (rollback integral).
function applyExecutorPlan(dbPath, plan, { confirmHash, outboxPath, failAfter = Infinity } = {}) {
    const { guildId: G, userId: U } = validatePlanShape(plan);
    if (!HASH_RE.test(String(confirmHash || '')) || confirmHash !== plan.stateHash) {
        throw Object.assign(new Error('SB-PRIVACY-004 — Confirmação ausente ou divergente do hash integral do plano (--confirm). Nada foi alterado; revise o plano e confirme deliberadamente.'), { code: 'SB-PRIVACY-004' });
    }
    const resolved = canonicalDbPath(dbPath);
    if (!fs.existsSync(resolved)) {
        throw Object.assign(new Error(`SB-PRIVACY-002 — Banco não encontrado: ${resolved}. Nada foi criado.`), { code: 'SB-PRIVACY-002' });
    }
    const dir = path.dirname(resolved);
    const outbox = outboxPath ? path.resolve(outboxPath) : path.join(dir, 'audit-outbox.jsonl');
    const outboxDir = path.dirname(outbox);
    const sameDir = (() => { try { return fs.realpathSync(outboxDir) === fs.realpathSync(dir); } catch { return path.resolve(outboxDir) === path.resolve(dir); } })();

    let lock;
    try { lock = acquireInstanceLock(dir); } catch (error) {
        throw Object.assign(new Error(`SB-LOCK-002 — Não foi possível estabelecer a exclusividade operacional: ${error.message} Nada foi alterado.`), { code: 'SB-LOCK-002' });
    }
    if (!lock) throw lockRefusalError(dir);
    let outboxGuard = null;
    let db = null;
    const operationId = randomUUID();
    let receiptInstallHash = null;
    const baseReceipt = (status, extra = {}) => ({
        operationId, tool: TOOL, version: PLAN_VERSION, status,
        installIdHash: receiptInstallHash,
        scope: { guildId: G, userId: U },
        appliedAt: new Date().toISOString(),
        planStateHash: plan.stateHash,
        ...extra,
    });
    try {
        if (!sameDir) {
            try {
                fs.mkdirSync(outboxDir, { recursive: true, mode: 0o700 });
                outboxGuard = acquireInstanceLock(outboxDir);
            } catch (error) {
                throw Object.assign(new Error(`SB-LOCK-002 — Não foi possível estabelecer a guarda da outbox: ${error.message} Nada foi alterado.`), { code: 'SB-LOCK-002' });
            }
            if (!outboxGuard) {
                throw Object.assign(new Error('SB-LOCK-003 — Outra instalação está utilizando o diretório da outbox. Nada foi alterado.'), { code: 'SB-LOCK-003' });
            }
        }
        const installId = getOrCreateInstallId(dir);
        receiptInstallHash = installIdHash(installId);
        const owner = ensureOutboxOwner(outboxDir, installId);
        if (owner.refused) {
            return baseReceipt('BLOCKED', {
                impediments: ['outbox.identity'],
                warnings: ['A outbox pertence a outra instalação (identidade divergente): aponte AUDIT_OUTBOX_PATH para o arquivo próprio desta instalação e reconcilie manualmente.'],
                deleted: 0, anonymized: 0, minimized: 0, integrity: null,
            });
        }
        if (installIdHash(installId) !== plan.install?.idHash) {
            throw Object.assign(new Error('SB-PRIVACY-006 — Plano vinculado a outra instalação (identidade divergente). Replaneje no banco correto. Nada foi alterado.'), { code: 'SB-PRIVACY-006' });
        }

        db = new Database(resolved, { timeout: 0 });
        if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') {
            throw Object.assign(new Error('SB-DB-001 — O banco falhou na verificação de integridade; aplicação recusada.'), { code: 'SB-DB-001' });
        }
        assertExecutorDbIdentity(db);
        // secure_delete reduz resíduos forenses nas páginas do banco ativo
        // durante ESTA operação; não promete apagamento físico (WAL/cópias
        // históricas seguem como limitação declarada).
        db.exec('PRAGMA secure_delete = ON');
        db.exec('BEGIN IMMEDIATE');
        let steps = 0;
        const step = (sql, ...params) => {
            steps++;
            if (steps > failAfter) throw new Error('falha injetada pelo harness (failAfter)');
            return db.prepare(sql).run(...params);
        };
        try {
            const outboxSnapNow = outboxSnapshot(outbox, G, U);
            const now = computeState(db, { guildId: G, userId: U, installHash: installIdHash(installId), outbox: outboxSnapNow });
            const structuralNow = structuralCounts(db, G);
            const countsNow = { ...now.counts, ...structuralNow };
            const plannedCounts = Object.fromEntries(plan.categories.map(c => [c.id, c.count]));
            const nowTotals = actionableTotals(countsNow);
            const plannedTotals = actionableTotals(plannedCounts);

            if (now.stateHash !== plan.stateHash) {
                if (nowTotals.all === 0 && plannedTotals.all > 0) {
                    db.exec('ROLLBACK');
                    return baseReceipt('NO_OP', {
                        alreadyApplied: true, deleted: 0, anonymized: 0, minimized: 0,
                        integrity: 'ok',
                        warnings: ['Nenhum registro acionável permanece no escopo: operação já aplicada anteriormente (revalidação de estado, sem contornar identidade).'],
                    });
                }
                if (nowTotals.all === 0 && plannedTotals.all === 0) {
                    db.exec('ROLLBACK');
                    return baseReceipt('NO_OP', {
                        alreadyApplied: false, deleted: 0, anonymized: 0, minimized: 0,
                        integrity: 'ok',
                        warnings: ['Plano vazio legítimo: nenhum registro acionável no escopo à época do estado atual.'],
                    });
                }
                const error = Object.assign(new Error('SB-PRIVACY-006 — Plano desatualizado: o estado relevante mudou após o planejamento (inclusive mudanças que preservam contagens). Replaneje e tente de novo. Nada foi alterado.'), { code: 'SB-PRIVACY-006' });
                throw error;
            }
            // Integridade do DOCUMENTO do plano: com o estado conferindo, as
            // contagens/hashes registrados devem ser exatamente os atuais.
            // Divergência = plano adulterado (as operações sempre derivam de
            // lógica interna, mas adulteração é recusada, nunca tolerada).
            for (const cat of plan.categories) {
                if (cat.id === 'discord.external') continue;
                const currentCount = cat.id === 'outbox.matches' ? outboxSnapNow.matches : countsNow[cat.id];
                const currentHash = now.rowHashes[cat.id] || null;
                if (cat.count !== currentCount || (cat.rowHash != null && currentHash !== null && cat.rowHash !== currentHash)) {
                    throw Object.assign(new Error(`SB-PRIVACY-003 — Plano adulterado: categoria ${cat.id} diverge do estado conferido. Replaneje a partir do banco. Nada foi alterado.`), { code: 'SB-PRIVACY-003' });
                }
            }
            const impediments = currentImpediments(countsNow, outboxSnapNow, 'match');
            if (impediments.length) {
                db.exec('ROLLBACK');
                return baseReceipt('BLOCKED', {
                    impediments, deleted: 0, anonymized: 0, minimized: 0, integrity: 'ok',
                    warnings: ['Impedimentos ativos exigem resolução operacional antes da exclusão (jobs/tempbans/outbox): nenhum registro foi alterado. Não cancele operações legítimas apenas para excluir.'],
                });
            }
            if (plannedTotals.all === 0) {
                db.exec('ROLLBACK');
                return baseReceipt('NO_OP', {
                    alreadyApplied: false, deleted: 0, anonymized: 0, minimized: 0, integrity: 'ok',
                    warnings: ['Plano vazio legítimo: nenhum registro acionável no escopo.'],
                });
            }

            let deleted = 0;
            let anonymized = 0;
            let minimized = 0;
            const del = (sql, ...p) => { deleted += step(sql, ...p).changes; };
            const anon = (sql, ...p) => { anonymized += step(sql, ...p).changes; };
            // Ordem: participações PRÓPRIAS → registros próprios →
            // minimização de jobs terminais → desvinculações preservando
            // terceiros. Sugestões do titular viram cascas desvinculadas
            // (V4-017A-01): votos de TERCEIROS sobre elas são preservados;
            // só o voto do próprio titular sai (com ajuste dos contadores).
            {
                // Ajusta os contadores de TODAS as sugestões da guild votadas
                // pelo titular (dele ou de terceiros) antes de remover só a
                // participação dele — agregados alheios permanecem coerentes.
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
            // Jobs terminais do titular: concluídos/cancelados são removidos;
            // falhos preservam apenas diagnóstico mínimo (sem texto/IDs).
            del("DELETE FROM jobs WHERE guild_id=? AND status IN ('done','cancelled') AND json_valid(payload) AND (json_extract(payload,'$.userId')=? OR json_extract(payload,'$.moderatorId')=?)", G, U, U);
            {
                // Reconstrução por ALLOWLIST (ALTA-A1): payload falho passa a
                // conter SOMENTE o marcador — nenhum texto livre (motivo/
                // mensagem), ID de terceiro (moderatorId) ou chave aninhada
                // desconhecida sobrevive. Jobs falhos são terminais (nunca
                // reivindicados de novo), então o payload não é necessário
                // à operação; kind/status/outcome/attempts ficam nas colunas.
                const failed = db.prepare("SELECT id FROM jobs WHERE guild_id=? AND status='failed' AND json_valid(payload) AND (json_extract(payload,'$.userId')=? OR json_extract(payload,'$.moderatorId')=?)").all(G, U, U);
                for (const job of failed) {
                    const r = step('UPDATE jobs SET payload=? WHERE id=? AND guild_id=?', JSON.stringify({ userId: ANON }), job.id, G);
                    minimized += r.changes;
                }
            }
            anon('UPDATE warns SET moderator_id=? WHERE guild_id=? AND moderator_id=?', ANON, G, U);
            anon('UPDATE stats_mod SET alvo_id=? WHERE guild_id=? AND alvo_id=?', ANON, G, U);
            anon('UPDATE stats_mod SET moderator_id=? WHERE guild_id=? AND moderator_id=?', ANON, G, U);
            anon('UPDATE tickets SET closed_by=? WHERE guild_id=? AND closed_by=?', ANON, G, U);
            anon('UPDATE giveaways SET host_id=? WHERE guild_id=? AND host_id=?', ANON, G, U);

            const afterSnap = outboxSnapshot(outbox, G, U);
            const after = computeState(db, { guildId: G, userId: U, installHash: installIdHash(installId), outbox: afterSnap });
            const afterCounts = { ...after.counts, ...structuralCounts(db, G) };
            if (actionableTotals(afterCounts).all !== 0) {
                throw new Error('Verificação pós-aplicação falhou: restaram registros acionáveis no escopo.');
            }
            if (db.prepare('PRAGMA foreign_key_check').get()) throw new Error('Falha de integridade referencial pós-aplicação.');
            if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') throw new Error('Falha de integridade pós-aplicação.');
            db.exec('COMMIT');

            const review = Object.keys(EXECUTOR_ACTIONS).filter(id => EXECUTOR_ACTIONS[id] === 'DEIDENTIFY_LIMITED_REVIEW' && (plannedCounts[id] || 0) > 0);
            return baseReceipt('COMPLETED_WITH_EXTERNAL_ACTIONS_PENDING', {
                alreadyApplied: false, deleted, anonymized, minimized,
                planned: plannedTotals, reviewCategories: review,
                impediments: [],
                integrity: 'ok',
                warnings: [
                    'Registros locais tratados. Backups anteriores NÃO foram alterados (restore reintroduz os dados).',
                    'Dados no Discord permanecem externos e exigem ações do operador nas ferramentas do Discord.',
                    ...(review.length ? [`Registros compartilhados desvinculados e marcados para revisão: ${review.join(', ')}.`] : []),
                    ...(minimized > 0 ? ['Jobs falhos foram minimizados preservando apenas diagnóstico operacional.'] : []),
                ],
            });
        } catch (error) {
            try { db.exec('ROLLBACK'); } catch { /* sem transação ativa */ }
            if (error.code === 'SB-PRIVACY-006' || error.code === 'SB-PRIVACY-003') throw error;
            return baseReceipt('FAILED_ROLLED_BACK', {
                deleted: 0, anonymized: 0, minimized: 0, integrity: null,
                warnings: [`A transação foi desfeita integralmente: nenhum registro foi alterado. Causa: ${String(error.message || error).slice(0, 200)}`],
            });
        }
    } finally {
        try { db?.close(); } catch { /* já fechado */ }
        try { outboxGuard?.release(); } catch { /* já liberado */ }
        lock.release();
    }
}

module.exports = {
    TOOL, PLAN_VERSION, ANON,
    buildExecutorPlan, applyExecutorPlan, validatePlanShape,
    EXECUTOR_ACTIONS, BLOCKING_IDS,
};
