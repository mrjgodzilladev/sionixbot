'use strict';

const byId = id => document.getElementById(id);
const pages = {
    overview: 'Visão geral', setup: 'Setup Studio', moderation: 'Moderação', tickets: 'Tickets',
    roles: 'Painéis de cargos', automation: 'Automações', giveaways: 'Sorteios', polls: 'Enquetes', suggestions: 'Sugestões',
    security: 'Segurança', observability: 'Observabilidade',
    expirations: 'Revisão de tempbans',
};
const modules = { tickets: 'Atendimento', giveaway: 'Sorteios', automod: 'Moderação de mensagens' };
const fields = {
    id: 'ID', alvo_id: 'Usuário', moderator_id: 'Moderador', acao: 'Ação', motivo: 'Motivo', created_at: 'Criação',
    category: 'Categoria', status: 'Estado', closed_at: 'Encerramento', closed_by: 'Encerrado por',
    channel_id: 'Canal', message_id: 'Mensagem', role_id: 'Cargo', enabled: 'Ativo', kind: 'Tipo', due_at: 'Prazo',
    attempts: 'Tentativas', outcome: 'Resultado', prize: 'Prêmio', winners: 'Vencedores', ends_at: 'Término',
    ended: 'Encerrado', question: 'Pergunta', upvotes: 'A favor', downvotes: 'Contra',
    control: 'Controle', metric: 'Métrica', value: 'Valor',
};
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
let session;
let guilds = [];
let sequence = 0;
let filter = '';
let page = 1;

function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (className) element.className = className;
    return element;
}

function link(label, path, className) {
    const anchor = node('a', label, className);
    anchor.href = path;
    return anchor;
}

function button(label, action) {
    const el = node('button', label);
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
}

async function api(path, method = 'GET', body) {
    const headers = method === 'GET' ? {} : { 'X-CSRF-Token': session.csrf };
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (!response.ok) {
        const messages = {
            400: 'Revise os dados informados.', 401: 'Sua sessão expirou. Atualize a página para entrar.',
            403: 'Você precisa de permissões adicionais para esta ação.', 404: 'Módulo indisponível para esta comunidade.',
            409: 'Outra alteração foi salva. Atualize a página antes de tentar novamente.',
            422: 'Há campos ou referências inválidas. Revise a configuração.',
            429: 'Muitas solicitações. Aguarde e tente novamente.',
        };
        throw new Error(messages[response.status] ?? 'Serviço temporariamente indisponível.');
    }
    return response.status === 204 ? null : response.json();
}

function message(text = '') {
    byId('notice').textContent = text;
}

function overview(content, guild, data) {
    const hero = node('div', null, 'hero');
    const health = data.alerts > 0
        ? ['Degradado — tarefas falhadas precisam de atenção', 'status-pill warn']
        : data.reviews > 0
            ? ['Atenção — revisões manuais registradas (ver Expirações)', 'status-pill warn']
            : data.gateway === 'simulado'
                ? ['Demonstração — gateway simulado', 'status-pill']
                : ['Saudável', 'status-pill ok'];
    hero.append(node('p', 'Community Command Center', 'eyebrow'), node('h1', guild.name),
        node('p', `Gateway ${data.gateway} · Atualizado às ${date.format(data.collectedAt)}`),
        node('p', health[0], health[1]));
    const metrics = node('div', null, 'grid');
    for (const [label, value, target] of [
        ['Tickets abertos', data.tickets, 'tickets'], ['Casos registrados', data.cases, 'moderation'],
        ['Tarefas pendentes', data.pending, 'automation'], ['Alertas da fila', data.alerts, 'automation'],
    ]) {
        const card = link('', '#' + target, 'metric' + (label === 'Alertas da fila' && value ? ' warn' : ''));
        card.append(node('span', label), node('strong', value));
        metrics.append(card);
    }
    const panel = node('section', null, 'panel');
    panel.append(node('h2', 'Módulos'), link('Editar configuração', '#setup'));
    for (const [key, active] of Object.entries(data.modules)) {
        const row = node('div', null, 'module-row');
        row.append(node('span', modules[key] ?? key), node('strong', active ? 'Ativo' : 'Desativado', active ? '' : 'muted'));
        panel.append(row);
    }
    content.append(hero, metrics, panel);
    if (session.demo) {
        const actions = node('div', null, 'actions');
        content.append(actions);
        actions.append(button('Reiniciar demonstração', async () => {
            try { await api('/api/demo/reset', 'POST'); await render(); message('Dados fictícios reiniciados.'); }
            catch (error) { message(error.message); }
        }));
    }
}

function setup(content, data, path) {
    const form = node('form', null, 'panel');
    function group(legendText) {
        const fieldset = node('fieldset', null, 'group');
        fieldset.append(node('legend', legendText));
        const grid = node('div', null, 'form-grid');
        fieldset.append(grid);
        form.append(fieldset);
        return grid;
    }
    function field(label, el, parent) {
        const wrapper = node('label', label);
        wrapper.append(el);
        parent.append(wrapper);
        return el;
    }
    function hint(parent, text) {
        parent.append(node('p', text, 'hint'));
    }
    function input(label, value, maxLength, parent) {
        const el = node('input');
        el.value = value;
        el.maxLength = maxLength;
        return field(label, el, parent);
    }
    function select(label, options, value, parent) {
        const el = node('select');
        el.add(new Option('Sem seleção', ''));
        for (const option of options) el.add(new Option(option.name, option.id));
        if (value && !options.some(option => option.id === value)) el.add(new Option('Referência indisponível', value));
        el.value = value;
        return field(label, el, parent);
    }
    function toggle(label, enabled, parent) {
        const input = node('input');
        input.type = 'checkbox';
        input.checked = enabled;
        const wrapper = node('label', null, 'check');
        wrapper.append(input, node('span', label));
        parent.append(wrapper);
        return input;
    }
    const serverGrid = group('Servidor');
    const prefix = input('Prefixo dos comandos', data.prefix, 3, serverGrid);
    hint(serverGrid, 'Prefixo usado pelos comandos de texto (1 a 3 caracteres, sem espaços). Comandos de barra não dependem dele.');

    const ticketsGrid = group('Atendimento (tickets)');
    const categories = field('Categorias de tickets, uma por linha', node('textarea'), ticketsGrid);
    categories.value = data.categories.join('\n');
    const category = select('Categoria Discord dos tickets', data.options.categories, data.categoryId, ticketsGrid);
    const role = select('Cargo de suporte', data.options.roles, data.supportRoleId, ticketsGrid);
    hint(ticketsGrid, 'Sem cargo de suporte e categorias, ninguém consegue abrir tickets.');

    const giveawayGrid = group('Sorteios');
    hint(giveawayGrid, 'Desativar impede criar/participar; sorteios já criados são concluídos normalmente.');
    const automodGrid = group('Moderação de mensagens');
    hint(automodGrid, 'Filtros de conteúdo das mensagens. Depende das intents de mensagens do bot no Discord.');

    const welcomeGrid = group('Boas-vindas');
    const welcoming = toggle('Enviar boas-vindas no canal', data.welcome.enabled, welcomeGrid);
    const channel = select('Canal de boas-vindas', data.options.channels, data.welcome.channelId, welcomeGrid);
    const welcome = input('Mensagem de boas-vindas', data.welcome.message, 1000, welcomeGrid);
    hint(welcomeGrid, 'Boas-vindas para novos membros dependem da intent de membros do bot.');

    const moduleParents = { tickets: ticketsGrid, giveaway: giveawayGrid, automod: automodGrid };
    const switches = Object.entries(data.modules).map(([key, enabled]) => [key, toggle(modules[key] ?? key, enabled, moduleParents[key] || serverGrid)]);
    const preview = node('details');
    preview.append(node('summary', 'Prévia das alterações'));
    const values = node('pre');
    preview.append(values);
    function changes() {
        return {
            revision: data.revision, prefix: prefix.value, categories: categories.value.split('\n').map(s => s.trim()).filter(Boolean),
            categoryId: category.value, supportRoleId: role.value,
            modules: Object.fromEntries(switches.map(([key, box]) => [key, box.checked])),
            welcome: { enabled: welcoming.checked, channelId: channel.value, message: welcome.value },
        };
    }
    function updatePreview() {
        values.textContent = [
            `Prefixo: ${prefix.value}`, `Categorias: ${changes().categories.join(', ')}`,
            `Categoria Discord: ${category.selectedOptions[0]?.text}`, `Suporte: ${role.selectedOptions[0]?.text}`,
            `Canal de boas-vindas: ${channel.selectedOptions[0]?.text}`, `Mensagem: ${welcome.value}`,
            ...switches.map(([key, box]) => `${modules[key]}: ${box.checked ? 'ativo' : 'desativado'}`),
            `Boas-vindas: ${welcoming.checked ? 'ativo' : 'desativado'}`,
        ].join('\n');
    }
    form.addEventListener('input', updatePreview);
    updatePreview();
    const save = node('button', 'Salvar configuração', 'primary');
    const actions = node('div', null, 'actions');
    actions.append(save);
    form.append(preview, actions);
    form.addEventListener('submit', async event => {
        event.preventDefault();
        save.disabled = true;
        try { await api(path, 'PUT', changes()); await render(); message('Configuração salva.'); }
        catch (error) { message(error.message); }
        finally { save.disabled = false; }
    });
    content.append(form);
}

function records(content, key, data, guildId) {
    const labels = { moderation: 'ID do usuário', tickets: 'Estado do ticket', automation: 'Estado da tarefa' };
    const panel = node('div', null, 'panel');
    if (labels[key]) {
        const search = node('form', null, 'actions');
        const label = node('label', labels[key] + ' ');
        const input = node('input');
        input.value = filter;
        input.maxLength = 32;
        label.append(input);
        search.append(label, node('button', 'Buscar'));
        search.addEventListener('submit', event => {
            event.preventDefault();
            filter = input.value.trim();
            page = 1;
            void render();
        });
        panel.append(search);
    }
    const { rows, next } = data;
    if (!rows.length) {
        panel.append(node('p', 'Nenhum registro para esta consulta.'));
    } else {
        const table = node('table');
        const keys = Object.keys(rows[0]);
        const head = table.createTHead().insertRow();
        keys.forEach(key => {
            const cell = node('th', fields[key] ?? key);
            cell.scope = 'col';
            head.append(cell);
        });
        if (key === 'automation' || key === 'tickets') {
            const cell = node('th', 'Ações');
            cell.scope = 'col';
            head.append(cell);
        }
        const body = table.createTBody();
        for (const row of rows) {
            const tr = body.insertRow();
            keys.forEach(key => {
                const value = row[key];
                tr.insertCell().textContent = value == null ? '—' : key.endsWith('_at')
                    ? date.format(value) : ['enabled', 'ended'].includes(key) ? (value ? 'Sim' : 'Não') : String(value);
            });
            if (key === 'automation') {
                const cell = tr.insertCell();
                if (row.status === 'pending' && row.kind === 'reminder') {
                    cell.append(button('Cancelar lembrete', async () => {
                        if (!confirm('Cancelar este lembrete pendente?')) return;
                        try {
                            await api(`/api/guilds/${guildId}/cancel-reminder`, 'POST', { id: row.id, confirmed: true });
                            await render();
                            message('Lembrete cancelado.');
                        } catch (error) { message(error.message); }
                    }));
                }
            }
            if (key === 'tickets') {
                const cell = tr.insertCell();
                if (row.status === 'aberto') {
                    cell.append(button('Encerrar ticket', async () => {
                        if (!confirm(session.demo ? 'Simular o encerramento deste ticket?'
                            : 'Encerrar o ticket e remover seu canal no Discord?')) return;
                        try {
                            await api(`/api/guilds/${guildId}/close-ticket`, 'POST', { id: row.id, confirmed: true });
                            await render();
                            message('Ticket encerrado.');
                        } catch (error) { message(error.message); }
                    }));
                }
            }
        }
        const scroll = node('div', null, 'table-scroll');
        scroll.tabIndex = 0;
        scroll.setAttribute('role', 'region');
        scroll.setAttribute('aria-label', pages[key]);
        scroll.append(table);
        panel.append(scroll);
    }
    const actions = node('div', null, 'actions');
    if (page > 1) actions.append(button('Página anterior', () => { page--; void render(); }));
    if (next) actions.append(button('Próxima página', () => { page = next; void render(); }));
    panel.append(actions);
    content.append(panel);
}

async function render() {
    const attempt = ++sequence;
    const content = byId('content');
    content.replaceChildren();
    const guild = guilds.find(guild => guild.id === byId('community').value);
    if (!guild) return message('Nenhuma comunidade administrável encontrada.');
    const hash = location.hash.slice(1);
    const view = Object.hasOwn(pages, hash) ? hash : 'overview';
    for (const anchor of byId('nav').querySelectorAll('a')) {
        if (anchor.hash === '#' + view) anchor.setAttribute('aria-current', 'page');
        else anchor.removeAttribute('aria-current');
    }
    if (view !== 'overview') content.append(node('p', guild.name, 'eyebrow'), node('h1', pages[view]));
    message('Carregando…');
    const path = `/api/guilds/${guild.id}/${view}`;
    try {
        const response = await api(path + '?page=' + page + '&filter=' + encodeURIComponent(filter));
        if (attempt !== sequence) return;
        if (view === 'overview') overview(content, guild, response);
        else if (view === 'setup') setup(content, response, path);
        else records(content, view, response, guild.id);
        message();
    } catch (error) {
        if (attempt === sequence) message(error.message);
    }
}

async function start() {
    const theme = byId('theme');
    function setTheme(dark) {
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        theme.setAttribute('aria-pressed', String(dark));
        theme.textContent = dark ? 'Tema claro' : 'Tema escuro';
    }
    setTheme(matchMedia('(prefers-color-scheme: dark)').matches);
    theme.addEventListener('click', () => setTheme(theme.getAttribute('aria-pressed') === 'false'));
    try {
        session = await api('/api/session');
        byId('demo').hidden = !session.demo;
        if (!session.authenticated) {
            byId('content').append(node('h1', 'Community Operations Studio'), link('Entrar com Discord', '/auth/login', 'primary'));
            return message();
        }
        const logout = byId('logout');
        logout.hidden = session.demo;
        logout.addEventListener('click', async () => {
            try { await api('/auth/logout', 'POST'); location.reload(); }
            catch (error) { message(error.message); }
        });
        guilds = await api('/api/guilds');
        const select = byId('community');
        for (const guild of guilds) select.add(new Option(guild.name, guild.id));
        byId('community-label').hidden = !guilds.length;
        const nav = byId('nav');
        const menu = byId('menu');
        for (const [key, label] of Object.entries(pages)) nav.append(link(label, '#' + key));
        nav.hidden = !guilds.length;
        menu.hidden = nav.hidden;
        menu.addEventListener('click', () =>
            menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') === 'false')));
        function navigate() { filter = ''; page = 1; void render(); }
        window.addEventListener('hashchange', navigate);
        select.addEventListener('change', navigate);
        await render();
    } catch (error) { message(error.message); }
}

void start();
