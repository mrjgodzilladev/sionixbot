// Retention Planner SOMENTE LEITURA (GOV-017A Onda 4; política F1-RET-02).
//
// Classifica a elegibilidade potencial por categoria com base nos prazos
// aprovados como diretriz de governança — SEM expurgar, SEM aplicar plano,
// SEM cron e SEM opção destrutiva (qualquer tentativa de ativação é
// recusada na CLI com SB-RET-001). "Potencialmente elegível" significa apenas
// que o prazo diretriz venceu e nenhuma exceção conhecida se aplica; a
// decisão de manutenção efetiva continua exigindo processo/autorização
// próprios (F1-RET-02 permanece parcialmente atendido).
//
// Garantia de leitura: abre o banco via URI immutable=1 (como o Doctor) e
// só quando WAL está vazio/ausente e sem -shm; compara fingerprint antes/
// depois e declara INCONCLUSIVE se algo mudar. Nunca adquire lock de
// escrita, nunca cria horário/serviço, nunca imprime conteúdo pessoal.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { Database } = require('./sqlite-adapter');
const { schemaVersion, capacityReport } = require('./store');

const TOOL = 'sionixbot-retention-plan';
const DB_LIMIT_BYTES = 256 * 1024 * 1024;
const DAY_MS = 86400000;

const POLICY = {
    'jobs.terminal': { label: 'Jobs terminais (done/failed/cancelled) sem pendências', days: 90 },
    'tickets.closed': { label: 'Tickets fechados', months: 12 },
    'stats_mod': { label: 'Histórico de moderação (stats_mod)', months: 24 },
    'warns': { label: 'Avisos (warns)', rule: 'permanência + 12 meses após saída comprovada (sem mecanismo hoje)' },
    'suggestions': { label: 'Sugestões encerradas (sem marcador de encerramento)', months: 12 },
    'polls': { label: 'Enquetes encerradas (sem marcador de encerramento)', months: 12 },
    'giveaways.ended': { label: 'Sorteios encerrados (+ entradas associadas)', months: 12 },
    'role_panels': { label: 'Painéis de cargos (órfãos exigem revisão manual)' },
};

// Soma meses de calendário (UTC) com clamp de dia (31/jan + 1m -> 28/fev).
function addMonthsClamped(ms, months) {
    const d = new Date(ms);
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + months);
    const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, lastDay));
    return d.getTime();
}

function fingerprint(file) {
    try {
        const st = fs.statSync(file);
        return { exists: true, size: st.size, hash: createHash('sha256').update(fs.readFileSync(file)).digest('hex') };
    } catch {
        return { exists: false, size: 0, hash: null };
    }
}

function statSize(file) {
    try { return fs.statSync(file).size; } catch { return null; }
}

function emptyCat(id) {
    return {
        id, label: POLICY[id]?.label || id,
        total: 0, potentiallyEligible: 0, blocked: 0, review: 0, withinPeriod: 0, unknownAge: 0,
        note: null,
    };
}

function buildRetentionPlan(dbPath, { now = Date.now(), outboxPath } = {}) {
    const resolved = path.resolve(dbPath);
    if (!fs.existsSync(resolved)) {
        throw Object.assign(new Error(`SB-RET-002 — Banco não encontrado: ${resolved}. Nada foi criado ou alterado.`), { code: 'SB-RET-002' });
    }
    const dir = path.dirname(resolved);
    const reference = new Date(now);
    const result = {
        tool: TOOL,
        version: 1,
        mode: 'read-only (somente planejamento — retenção automática DESABILITADA; nenhuma expulsão implementada)',
        referenceDate: reference.toISOString(),
        policy: POLICY,
        status: 'COMPLETED',
        categories: [],
        capacity: null,
        limits: [
            'Prazos são diretrizes de governança (F1-RET-02): elegível potencial ≠ ordem de exclusão.',
            'Warns não têm evidência de saída de guild nesta versão: sempre revisão, nunca elegíveis aqui.',
            'stats_mod com op_id preservam dependência de idempotência: revisão, nunca elegíveis automáticos.',
            'Sugestões/enquetes não têm marcador de encerramento no schema: idade é proxy declarado.',
            'Backups e outbox seguem políticas próprias; este plano não os altera nem os declara elegíveis.',
        ],
    };
    const walSize = statSize(resolved + '-wal');
    const shmExists = fs.existsSync(resolved + '-shm');
    if ((walSize !== null && walSize > 0) || shmExists) {
        result.status = 'INCONCLUSIVE';
        result.inconclusiveReason = 'WAL com conteúdo e/ou -shm presente (banco possivelmente ativo): leitura consistente indisponível sem abrir em modo de escrita. Pare o bot ou use uma cópia verificada.';
        return result;
    }
    const before = fingerprint(resolved);
    let db = null;
    try {
        db = new Database(pathToFileURL(resolved).href + '?immutable=1', { readOnly: true });
        if (db.prepare('PRAGMA quick_check(1)').get().quick_check !== 'ok') {
            result.status = 'INCONCLUSIVE';
            result.inconclusiveReason = 'quick_check falhou na leitura imutável.';
            return result;
        }
        const userVersion = db.prepare('PRAGMA user_version').get().user_version;
        result.schemaUserVersion = userVersion;
        if (userVersion > schemaVersion) {
            result.status = 'INCONCLUSIVE';
            result.inconclusiveReason = `Schema user_version=${userVersion} mais novo que este código (até ${schemaVersion}).`;
            return result;
        }
        const tables = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r => r.name));
        const count = (sql, ...p) => (db.prepare(sql).get(...p)?.c ?? 0);
        const cat = (id) => { const c = emptyCat(id); result.categories.push(c); return c; };

        // jobs
        {
            const c = cat('jobs.terminal');
            const nt = cat('jobs.nonTerminal');
            nt.label = 'Jobs pendentes/em execução (nunca elegíveis)';
            if (tables.has('jobs')) {
                const cutoff90 = now - POLICY['jobs.terminal'].days * DAY_MS;
                c.total = count("SELECT count(*) c FROM jobs WHERE status IN ('done','failed','cancelled')");
                c.potentiallyEligible = count("SELECT count(*) c FROM jobs WHERE status IN ('done','failed','cancelled') AND due_at IS NOT NULL AND due_at < ?", cutoff90);
                c.unknownAge = count("SELECT count(*) c FROM jobs WHERE status IN ('done','failed','cancelled') AND (due_at IS NULL OR due_at > ?)", now);
                c.withinPeriod = Math.max(0, c.total - c.potentiallyEligible - c.unknownAge);
                nt.total = count("SELECT count(*) c FROM jobs WHERE status IN ('pending','running')");
                nt.blocked = nt.total;
            } else { c.note = 'schema legado sem jobs'; nt.note = 'schema legado sem jobs'; }
        }
        // tickets
        {
            const closed = cat('tickets.closed');
            const open = cat('tickets.open');
            open.label = 'Tickets abertos (nunca elegíveis)';
            if (tables.has('tickets')) {
                const cutoff = addMonthsClamped(now, -POLICY['tickets.closed'].months);
                closed.total = count("SELECT count(*) c FROM tickets WHERE status='fechado'");
                closed.potentiallyEligible = count("SELECT count(*) c FROM tickets WHERE status='fechado' AND closed_at IS NOT NULL AND closed_at < ?", cutoff);
                closed.unknownAge = count("SELECT count(*) c FROM tickets WHERE status='fechado' AND (closed_at IS NULL OR closed_at > ?)", now);
                closed.withinPeriod = Math.max(0, closed.total - closed.potentiallyEligible - closed.unknownAge);
                open.total = count("SELECT count(*) c FROM tickets WHERE status='aberto'");
                open.blocked = open.total;
            }
        }
        // stats_mod
        {
            const c = cat('stats_mod');
            if (tables.has('stats_mod')) {
                const cutoff = addMonthsClamped(now, -POLICY['stats_mod'].months);
                const hasOpId = tables.has('stats_mod') && db.prepare("SELECT 1 FROM pragma_table_info('stats_mod') WHERE name='op_id'").get();
                c.total = count('SELECT count(*) c FROM stats_mod');
                c.potentiallyEligible = count(`SELECT count(*) c FROM stats_mod WHERE created_at < ? ${hasOpId ? "AND op_id IS NULL" : ''}`, cutoff);
                if (hasOpId) {
                    c.review = count("SELECT count(*) c FROM stats_mod WHERE created_at < ? AND op_id IS NOT NULL", cutoff);
                    c.note = 'antigos com op_id: dependência de idempotência (revisão)';
                }
                c.unknownAge = count('SELECT count(*) c FROM stats_mod WHERE created_at IS NULL OR created_at > ?', now);
                c.withinPeriod = Math.max(0, c.total - c.potentiallyEligible - c.review - c.unknownAge);
            }
        }
        // warns — sem evidência de saída: revisão integral
        {
            const c = cat('warns');
            if (tables.has('warns')) {
                c.total = count('SELECT count(*) c FROM warns');
                c.review = c.total;
                c.note = 'sem mecanismo confiável de saída da guild: nunca elegível neste planejador';
            }
        }
        // suggestions / polls (proxy por idade; sem marcador de encerramento)
        for (const [id, table] of [['suggestions', 'suggestions'], ['polls', 'polls']]) {
            const c = cat(id);
            if (tables.has(table)) {
                const cutoff = addMonthsClamped(now, -POLICY[id].months);
                c.total = count(`SELECT count(*) c FROM ${table}`);
                c.potentiallyEligible = count(`SELECT count(*) c FROM ${table} WHERE created_at < ?`, cutoff);
                c.unknownAge = count(`SELECT count(*) c FROM ${table} WHERE created_at IS NULL OR created_at > ?`, now);
                c.withinPeriod = Math.max(0, c.total - c.potentiallyEligible - c.unknownAge);
                c.note = 'proxy por idade de criação (schema sem encerramento); revisão humana antes de qualquer manutenção';
            }
        }
        // giveaways encerrados + entradas
        {
            const c = cat('giveaways.ended');
            if (tables.has('giveaways')) {
                const cutoff = addMonthsClamped(now, -POLICY['giveaways.ended'].months);
                c.total = count('SELECT count(*) c FROM giveaways');
                c.potentiallyEligible = count("SELECT count(*) c FROM giveaways WHERE ended=1 AND ends_at < ?", cutoff);
                c.blocked = count('SELECT count(*) c FROM giveaways WHERE ended=0');
                c.unknownAge = count("SELECT count(*) c FROM giveaways WHERE ended=1 AND (ends_at IS NULL OR ends_at > ?)", now);
                c.withinPeriod = Math.max(0, c.total - c.potentiallyEligible - c.blocked - c.unknownAge);
                const entries = tables.has('giveaway_entries')
                    ? count('SELECT count(*) c FROM giveaway_entries e JOIN giveaways g ON g.id=e.giveaway_id WHERE g.ended=1 AND g.ends_at < ?', cutoff)
                    : 0;
                c.note = `entradas associadas a sorteios elegíveis potenciais: ${entries} (contagem informativa)`;
            }
        }
        // role_panels — revisão manual
        {
            const c = cat('role_panels');
            if (tables.has('role_panels')) {
                c.total = count('SELECT count(*) c FROM role_panels');
                c.review = c.total;
                c.note = 'órfãos só são detectáveis com o Discord (mensagem removida): revisão manual';
            }
        }
        // reminders legado: a migração v2 copiou p/ jobs mas reteve a tabela
        // — histórico somente-leitura aqui (o executor individual o exclui
        // por escopo; retenção em massa não se aplica a esta etapa).
        {
            const c = cat('reminders.legacy');
            c.label = 'Lembretes legados (tabela reminders retida na migração)';
            if (tables.has('reminders')) {
                c.total = count('SELECT count(*) c FROM reminders');
                c.review = c.total;
                c.note = 'histórico da tabela legada; fora de qualquer expulsão por idade nesta ferramenta';
            } else { c.note = 'tabela legada ausente neste schema'; }
        }
        // outbox pendente (bloqueante informativo; nunca elegível)
        {
            const ob = emptyCat('outbox.pending');
            ob.label = 'Linhas pendentes no outbox de auditoria (nunca elegíveis)';
            const file = outboxPath ? path.resolve(outboxPath) : path.join(dir, 'audit-outbox.jsonl');
            try {
                const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
                ob.total = lines.length;
                ob.blocked = lines.length;
            } catch { ob.total = 0; ob.blocked = 0; ob.note = 'outbox ausente ou ilegível'; }
            result.categories.push(ob);
        }
        // capacidade (diagnóstico existente reutilizado)
        try {
            const cap = capacityReport(db);
            const ratio = cap.bytes / DB_LIMIT_BYTES;
            result.capacity = {
                bytes: cap.bytes, limitBytes: DB_LIMIT_BYTES,
                ratio: Math.round(ratio * 10000) / 10000,
                alert: ratio >= 0.95 ? 'CRITICO' : ratio >= 0.8 ? 'ATENCAO' : 'OK',
                totalRows: cap.totalRows,
                note: 'journal_size_limit (8 MiB) limita o WAL, não é teto absoluto de armazenamento.',
            };
        } catch { result.capacity = null; }

        const after = fingerprint(resolved);
        const walAfter = statSize(resolved + '-wal');
        if ((walAfter !== null && walAfter > 0) || fs.existsSync(resolved + '-shm')) {
            result.status = 'INCONCLUSIVE';
            result.inconclusiveReason = 'WAL/SHM surgiu ou cresceu durante a leitura: retrato descartado por consistência.';
            result.categories = [];
            result.capacity = null;
            return result;
        }
        if (before.hash !== after.hash || before.size !== after.size) {
            result.status = 'INCONCLUSIVE';
            result.inconclusiveReason = 'O arquivo mudou durante a leitura imutável: resultado descartado.';
            result.categories = [];
            result.capacity = null;
        }
        return result;
    } finally {
        try { db?.close(); } catch { /* já fechado */ }
    }
}

module.exports = { TOOL, POLICY, buildRetentionPlan, addMonthsClamped };
