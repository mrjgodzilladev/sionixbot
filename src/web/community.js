const { readSettings, saveSettings } = require('../core/guild-settings');

function summary(store, id) {
    const counts = store.raw.prepare(`SELECT
        (SELECT count(*) FROM tickets WHERE guild_id=? AND status='aberto') AS tickets,
        (SELECT count(*) FROM stats_mod WHERE guild_id=?) AS cases,
        (SELECT count(*) FROM jobs WHERE guild_id=? AND status IN ('pending','running')) AS pending,
        (SELECT count(*) FROM jobs WHERE guild_id=? AND status='failed') AS alerts,
        (SELECT count(*) FROM jobs WHERE guild_id=? AND outcome='review_required') AS reviews`)
        .get(id, id, id, id, id);
    return { ...counts, modules: readSettings(store, id).settings.modules, collectedAt: Date.now() };
}

function security(store, guild) {
    const data = setup(store, guild);
    const rows = [
        { control: 'Transcrições', status: 'Desabilitadas' },
        { control: 'Tempban', status: 'Revisão manual' },
        { control: 'Permissões de configuração',
            status: guild.permissions.roles && guild.permissions.tickets ? 'Edição disponível' : 'Somente leitura' },
    ];
    for (const [control, id, options] of [
        ['Canal de boas-vindas', data.welcome.channelId, data.options.channels],
        ['Categoria de tickets', data.categoryId, data.options.categories],
        ['Cargo de suporte', data.supportRoleId, data.options.roles],
    ]) {
        if (id && !options.some(option => option.id === id)) rows.push({ control, status: 'Referência indisponível' });
    }
    // Diagnóstico SOMENTE LEITURA de órfãos (V4-F1-06): nunca apaga canais
    // nem registros — apenas indica onde há divergência para revisão manual.
    try {
        const openTickets = typeof store.listOpenTickets === 'function' ? store.listOpenTickets(guild.id) : [];
        const channelIds = new Set((data.options.channels || []).map(c => c.id));
        const missingChannels = openTickets.filter(t => !channelIds.has(t.channel_id)).length;
        const registered = new Set(store.raw.prepare('SELECT channel_id FROM tickets WHERE guild_id=?').all(guild.id).map(r => r.channel_id));
        const orphanChannels = (data.options.channels || []).filter(c => /^ticket-\d+$/.test(c.name || '') && !registered.has(c.id)).length;
        if (missingChannels) rows.push({ control: 'Tickets abertos sem canal localizado', status: `${missingChannels} (diagnóstico)` });
        if (orphanChannels) rows.push({ control: 'Canais ticket-* sem registro', status: `${orphanChannels} (diagnóstico)` });
    } catch { /* diagnóstico é opcional */ }
    return { rows };
}

function operations(store, demo, operator) {
    if (!demo && !operator) return null;
    const start = performance.now();
    const { page_count: pages } = store.raw.prepare('PRAGMA page_count').get();
    const { page_size: pageSize } = store.raw.prepare('PRAGMA page_size').get();
    const { user_version: version } = store.raw.prepare('PRAGMA user_version').get();
    const cpu = process.cpuUsage();
    const memory = process.memoryUsage();
    let capacityRows = [];
    try {
        if (typeof store.getCapacity === 'function') {
            const capacity = store.getCapacity();
            capacityRows = [
                { metric: 'SQLite, linhas totais', value: String(capacity.totalRows) },
                ...capacity.tables.slice(0, 5).map(t => ({ metric: `SQLite, linhas em ${t.table}`, value: String(t.rows) })),
            ];
        }
    } catch { /* diagnóstico de capacidade é opcional */ }
    return { rows: [
        { metric: 'Disponibilidade do processo', value: Math.floor(process.uptime()) + ' s' },
        { metric: 'Memória RSS', value: (memory.rss / 1048576).toFixed(1) + ' MiB' },
        { metric: 'Heap em uso', value: (memory.heapUsed / 1048576).toFixed(1) + ' MiB' },
        { metric: 'CPU acumulada do processo', value: ((cpu.user + cpu.system) / 1e6).toFixed(2) + ' s' },
        { metric: 'SQLite, páginas lógicas', value: String(pages * pageSize) + ' bytes' },
        { metric: 'SQLite, versão de migração', value: String(version) },
        ...capacityRows,
        { metric: 'Leituras locais de diagnóstico', value: (performance.now() - start).toFixed(3) + ' ms' },
    ] };
}

function setup(store, guild) {
    const { settings, revision } = readSettings(store, guild.id);
    return {
        revision, prefix: settings.prefix, modules: settings.modules, categories: settings.tickets.categories,
        categoryId: settings.tickets.categoryId, supportRoleId: settings.tickets.supportRoleId,
        welcome: settings.welcome, options: { channels: guild.channels, categories: guild.categories, roles: guild.roles },
    };
}

function saveSetup(store, guild, body) {
    const { revision, prefix, modules, categories, categoryId, supportRoleId, welcome } = body;
    const { settings } = readSettings(store, guild.id);
    if (!Number.isSafeInteger(revision) || revision < 0 || typeof prefix !== 'string'
        || !Array.isArray(categories) || categories.length < 1 || new Set(categories).size !== categories.length
        || !modules || Object.keys(settings.modules).some(key => typeof modules[key] !== 'boolean')
        || typeof welcome?.enabled !== 'boolean' || typeof welcome?.message !== 'string') return 422;
    const validRef = (id, options) => id === '' || options.some(option => option.id === id);
    if (!validRef(categoryId, guild.categories) || !validRef(supportRoleId, guild.roles)
        || !validRef(welcome.channelId, guild.channels) || (welcome.enabled && !welcome.channelId)) return 422;
    try {
        return saveSettings(store, guild.id, revision, {
            ...settings, prefix, modules, tickets: { ...settings.tickets, categories, categoryId, supportRoleId },
            welcome: { ...settings.welcome, enabled: welcome.enabled, channelId: welcome.channelId, message: welcome.message },
        }) ? 204 : 409;
    } catch (error) {
        if (error.code) throw error;
        return 422;
    }
}

const views = Object.freeze({
    moderation: ['moderation', 'stats_mod', 'id, alvo_id, moderator_id, acao, motivo, created_at', 'id DESC', 'alvo_id'],
    tickets: ['tickets', 'tickets', 'id, category, status, created_at, closed_at, closed_by', 'id DESC', 'status'],
    roles: ['roles', 'role_panels', 'channel_id, message_id, role_id, approval IS NOT NULL AS enabled', 'message_id DESC'],
    automation: [null, 'jobs', 'id, kind, status, due_at, attempts, outcome', 'due_at DESC, id DESC', 'status'],
    giveaways: [null, 'giveaways', 'id, prize, winners, ends_at, ended', 'id DESC'],
    polls: [null, 'polls', 'id, question, created_at', 'id DESC'],
    suggestions: [null, 'suggestions', 'id, upvotes, downvotes, created_at', 'id DESC'],
    expirations: ['moderation', 'jobs', "id, json_extract(payload,'$.userId') AS alvo_id, due_at, attempts, outcome",
        'due_at DESC, id DESC', null, " AND kind='tempban' AND outcome='review_required'"],
});

function list(store, guild, view, page, filter) {
    if (!Object.hasOwn(views, view)) return undefined;
    const [permission, table, columns, order, filterColumn, condition = ''] = views[view];
    const allowed = permission === 'tickets'
        ? guild.permissions.tickets || guild.permissions.admin
        : guild.permissions[permission];
    if (permission && !allowed) return null;
    const clause = filter && filterColumn ? ` AND ${filterColumn}=?` : '';
    const params = clause ? [guild.id, filter] : [guild.id];
    const rows = store.raw.prepare(`SELECT ${columns} FROM ${table} WHERE guild_id=?${condition}${clause}
        ORDER BY ${order} LIMIT 21 OFFSET ?`).all(...params, (page - 1) * 20);
    return { rows: rows.slice(0, 20), next: rows.length === 21 ? page + 1 : null };
}

module.exports = { summary, setup, saveSetup, list, operations, security };
