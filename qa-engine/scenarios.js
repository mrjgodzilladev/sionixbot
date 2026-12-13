'use strict';

const { createStore } = require('../dist/core/store');
const { recordModerationAudit, replayOutbox } = require('../dist/core/moderation-audit');
const { Simulator, makeInteraction, assertAckWithinDeadline } = require('./simulator');
const { buildTwoGuildWorld } = require('./fixtures');
const { executeCleanup } = require('./cleanup');
const { PermissionFlagsBits: P } = require('discord.js');

// Classificação por cenário (Etapa E): o que é sintético/local, contrato,
// real automatizável (app/guild de teste + autorização) ou real com humano.
const INT_CLASSIFICATIONS = {
    'INT-01': 'real-automatable', 'INT-02': 'real-automatable', 'INT-03': 'synthetic',
    'INT-04': 'real-automatable', 'INT-05': 'real-automatable', 'INT-06': 'synthetic',
    'INT-07': 'real-automatable', 'INT-08': 'synthetic', 'INT-09': 'synthetic',
    'INT-10': 'synthetic', 'INT-11': 'synthetic', 'INT-12': 'synthetic',
    'INT-13': 'synthetic', 'INT-14': 'synthetic', 'INT-15': 'synthetic',
    'INT-16': 'synthetic', 'INT-17': 'synthetic', 'INT-18': 'synthetic',
    'INT-19': 'synthetic', 'INT-20': 'synthetic', 'INT-21': 'synthetic',
    'INT-22': 'synthetic', 'INT-23': 'synthetic', 'INT-24': 'synthetic',
    'INT-25': 'synthetic', 'INT-26': 'synthetic', 'INT-27': 'synthetic',
    'INT-28': 'synthetic', 'INT-29': 'synthetic', 'INT-30': 'synthetic',
    'INT-31': 'synthetic', 'INT-32': 'synthetic', 'INT-33': 'synthetic',
    'INT-34': 'synthetic', 'INT-35': 'synthetic', 'INT-36': 'synthetic',
    'INT-37': 'synthetic', 'INT-38': 'synthetic', 'INT-39': 'synthetic',
    'INT-40': 'synthetic', 'INT-41': 'real-automatable', 'INT-42': 'synthetic',
    'INT-43': 'synthetic', 'INT-44': 'synthetic', 'INT-45': 'synthetic',
    'INT-46': 'synthetic', 'INT-47': 'synthetic', 'INT-48': 'synthetic',
    'INT-49': 'synthetic', 'INT-50': 'synthetic',
};

function freshWorld(opts = {}) {
    return buildTwoGuildWorld({ intents: ['Guilds', 'GuildMessages'], ...opts });
}

function injectMocks(mocks, freshPaths = []) {
    const previous = new Map();
    for (const [name, exports] of Object.entries(mocks)) {
        const resolved = require.resolve(name);
        previous.set(resolved, require.cache[resolved]);
        require.cache[resolved] = { exports };
    }
    for (const p of freshPaths) delete require.cache[require.resolve(p)];
    return () => {
        for (const [resolved, entry] of previous) {
            if (entry) require.cache[resolved] = entry;
            else delete require.cache[resolved];
        }
        for (const p of freshPaths) delete require.cache[require.resolve(p)];
    };
}
function freshModule(p) { delete require.cache[require.resolve(p)]; }

// Cada executor constrói store/mundo próprios: o runner pode repetir a suíte
// no mesmo processo sem vazamento de estado entre cenários.
const SYNTHETIC_SCENARIOS = [
    {
        id: 'INT-33', classification: 'synthetic', guild: 'A/B',
        async run() {
            const store = createStore(':memory:');
            try {
                store.putSettings('guild-a', { prefix: '!a' });
                store.putSettings('guild-b', { prefix: '!b' });
                if (JSON.parse(store.getSettings('guild-a')).prefix !== '!a') throw new Error('config A incorreta');
                if (JSON.parse(store.getSettings('guild-b')).prefix !== '!b') throw new Error('config B incorreta/vazou');
                const snap = store.getSettingsSnapshot('guild-a');
                store.putSettings('guild-a', { prefix: '!!a' });
                if (store.replaceSettings('guild-a', snap.revision, { prefix: 'stale' }) !== false) {
                    throw new Error('revisão obsoleta deveria ser recusada (409)');
                }
                return { observed: 'settings isolados por guild; revisão obsoleta recusada' };
            } finally { store.raw.close(); }
        },
    },
    {
        id: 'INT-34', classification: 'synthetic', guild: 'A/B',
        async run() {
            const store = createStore(':memory:');
            try {
                store.createTicket('guild-a', 'chan-a', 'user-1', 'Suporte');
                store.createTicket('guild-b', 'chan-b', 'user-1', 'Suporte');
                let threw = false;
                try { store.createTicket('guild-a', 'chan-a2', 'user-1', 'Suporte'); } catch { threw = true; }
                if (!threw) throw new Error('segundo ticket aberto do mesmo usuário deveria falhar');
                if (store.listOpenTickets('guild-a').length !== 1 || store.listOpenTickets('guild-b').length !== 1) {
                    throw new Error('tickets vazaram entre guilds');
                }
                return { observed: '1 aberto por guild/usuário; duplicado na mesma guild recusado pelo índice' };
            } finally { store.raw.close(); }
        },
    },
    {
        id: 'INT-38', classification: 'synthetic', guild: 'A/B',
        async run() {
            const store = createStore(':memory:');
            try {
                store.addWarn('guild-a', 'user-1', 'mod-1', 'motivo sintético');
                if (store.getWarns('guild-b', 'user-1').length !== 0) throw new Error('warn vazou para outra guild');
                if (store.getWarns('guild-a', 'user-1').length !== 1) throw new Error('warn não persistiu na guild de origem');
                return { observed: 'warns/histórico escopados por guild_id' };
            } finally { store.raw.close(); }
        },
    },
    {
        id: 'INT-39', classification: 'synthetic', guild: 'A/B',
        async run() {
            const store = createStore(':memory:');
            try {
                store.enqueueJob('job-a', 'guild-a', 'reminder', {}, 100);
                store.enqueueJob('job-b', 'guild-b', 'reminder', {}, 50);
                const first = store.claimJob(60, 1000);
                if (first.id !== 'job-b' || first.guild_id !== 'guild-b') {
                    throw new Error(`claim fora de contexto: ${first.id}/${first.guild_id}`);
                }
                return { observed: 'jobs reivindicados por due_at preservando guild_id de origem' };
            } finally { store.raw.close(); }
        },
    },
    {
        id: 'INT-43', classification: 'synthetic', guild: 'A',
        async run() {
            const store = createStore(':memory:');
            try {
                store.enqueueJob('job-lease', 'guild-a', 'reminder', {}, 1);
                const first = store.claimJob(10, 100);
                if (!first || first.attempts !== 1) throw new Error('claim inicial falhou');
                const second = store.claimJob(200, 100);
                if (!second || second.id !== 'job-lease' || second.attempts !== 2) {
                    throw new Error('lease expirado não foi recuperado com attempts=2');
                }
                return { observed: 'lease expirado reenfileira e reivindica com attempts=2' };
            } finally { store.raw.close(); }
        },
    },
    {
        id: 'INT-49', classification: 'synthetic', guild: 'A',
        async run(ctx) {
            const store = createStore(':memory:');
            const { join } = require('node:path');
            const { tmpdir } = require('node:os');
            const { randomUUID } = require('node:crypto');
            const outbox = join(tmpdir(), `qa-outbox-${process.pid}-${randomUUID()}.jsonl`);
            try {
                const world = freshWorld();
                const guildId = world.guildA.guild.id;
                const failing = { registrarAcao: () => { throw new Error('synthetic db down'); } };
                const queued = recordModerationAudit(failing, {
                    guildId, moderatorId: 'mod', targetId: 'alvo', action: 'ban', reason: 'motivo sintético',
                }, outbox);
                if (!queued.queued) throw new Error('auditoria deveria ir para o outbox');
                if (replayOutbox(store, outbox).replayed !== 1) throw new Error('replay deveria aplicar 1');
                if (replayOutbox(store, outbox).replayed !== 0) throw new Error('segundo replay não deveria reaplicar');
                const rows = store.getHistoricoAlvo(guildId, 'alvo');
                if (rows.length !== 1 || rows[0].acao !== 'ban') throw new Error('registro não reconciliado exatamente 1×');
                return { observed: 'falha de auditoria enfileira; replay reconcilia exatamente uma vez (op_id)' };
            } finally { store.raw.close(); }
        },
    },
    {
        id: 'INT-23', classification: 'synthetic', guild: 'A',
        async run() {
            // Caminho real do produto: comando lock por prefixo sobre o simulador.
            const store = createStore(':memory:');
            const world = freshWorld();
            const { guildA } = world;
            const channel = guildA.channels.painel;
            channel.permissionOverwrites.setOverwrite(guildA.guild.id, { deny: ['SendMessages'] });
            const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => ({}) };
            const cleanup = injectMocks(
                { '../dist/core/database': store, '../dist/core/config': config },
                ['../dist/core/embed', '../dist/core/cooldown', '../dist/core/permissions', '../dist/commands/mod/lock'],
            );
            try {
                const cmd = require('../dist/commands/mod/lock');
                const replies = [];
                const mkMsg = (uid) => ({
                    author: { id: uid }, guild: guildA.guild, guildId: guildA.guild.id,
                    channel, channelId: channel.id,
                    reply: async (p) => { replies.push(p.embeds?.[0]?.data?.description || ''); },
                });
                await cmd.execute({ client: {}, message: mkMsg(guildA.members.admin.id), args: [], isSlash: false });
                if (store.getLockState(guildA.guild.id, channel.id)?.previous !== 'false') {
                    throw new Error('estado anterior (deny pré-existente) não registrado');
                }
                await cmd.execute({ client: {}, message: mkMsg(guildA.members.owner.id), args: ['unlock'], isSlash: false });
                const ow = channel.permissionOverwrites.cache.get(guildA.guild.id);
                if (!ow?.deny.has('SendMessages')) throw new Error('unlock não restaurou o deny pré-existente');
                if (store.getLockState(guildA.guild.id, channel.id)) throw new Error('registro não limpo após unlock');
                return { observed: 'lock real restaura a restrição prévia do @everyone ao destrancar' };
            } finally { cleanup(); freshModule('../dist/commands/mod/lock'); store.raw.close(); }
        },
    },
    {
        id: 'SYN-INTENTS', classification: 'synthetic', guild: 'A',
        async run() {
            const world = freshWorld();
            const member = world.guildA.members.member;
            if (world.sim.messageContentFor(member.id, 'conteúdo sintético') !== '') {
                throw new Error('sem MessageContent o conteúdo deveria vir vazio');
            }
            const sim2 = new Simulator({ intents: ['Guilds', 'GuildMessages', 'MessageContent'] });
            sim2.botId = world.sim.botId;
            if (sim2.messageContentFor(member.id, 'conteúdo sintético') !== 'conteúdo sintético') {
                throw new Error('com MessageContent o conteúdo deveria ser entregue');
            }
            if (member.presence !== null) throw new Error('presença deveria ser null sem GuildPresences');
            return { observed: 'contrato de intents: conteúdo/presença condicionados às intents (suporte ao INT-03)' };
        },
    },
    {
        id: 'INT-29', classification: 'synthetic', guild: 'A',
        async run() {
            // Seam real: core/permissions.revalidarAcao com overwrite revogando ManageChannels.
            const world = freshWorld();
            const { guildA } = world;
            const channel = guildA.channels.painel;
            const { revalidarAcao } = require('../dist/core/permissions');
            const replies = [];
            const mkCtx = (uid) => ({
                interaction: {
                    guild: guildA.guild, guildId: guildA.guild.id, channel, channelId: channel.id,
                    user: { id: uid }, member: guildA.guild.members.get(uid),
                    reply: async (p) => { replies.push(p); },
                    deferred: false, replied: false, editReply: async (p) => { replies.push(p); },
                },
            });
            const support = guildA.members.support;
            const before = await revalidarAcao(mkCtx(support.id), 'ManageChannels', undefined, null);
            if (!before) throw new Error('support deveria passar sem o overwrite');
            guildA.guild.overwrite(channel, guildA.roles.supportRole.id, { deny: ['ManageChannels'] });
            const after = await revalidarAcao(mkCtx(support.id), 'ManageChannels', undefined, null);
            if (after) throw new Error('revogação por overwrite deveria negar a revalidação');
            if (!JSON.stringify(replies).includes('permissões ou o alvo mudaram')) {
                throw new Error('negação deveria ser comunicada ao usuário');
            }
            return { observed: 'revalidarAcao nega após revogação por overwrite (mensagem verdadeira)' };
        },
    },
    {
        id: 'INT-26', classification: 'synthetic', guild: 'A',
        async run() {
            // Seam real: core/permissions.podePunir (ator e bot vs. hierarquia).
            const world = freshWorld();
            const { guildA } = world;
            const { podePunir } = require('../dist/core/permissions');
            const ctxOf = (uid) => ({
                interaction: {
                    member: guildA.guild.members.get(uid), guild: guildA.guild,
                    reply: async () => {}, editReply: async () => {},
                },
            });
            const mod = guildA.members.moderator;
            const owner = guildA.members.owner;
            const prot = guildA.members.protectedMember;
            const member = guildA.members.member;
            if (podePunir(ctxOf(mod.id), prot) !== false) throw new Error('moderador não deveria punir cargo protegido');
            if (podePunir(ctxOf(mod.id), member) !== true) throw new Error('moderador deveria punir membro comum');
            if (podePunir(ctxOf(owner.id), prot) !== false) throw new Error('bot não deveria punir cargo acima do seu');
            return { observed: 'podePunir nega por hierarquia do ator e do bot (dois sentidos)' };
        },
    },
    {
        id: 'INT-46', classification: 'synthetic', guild: 'A',
        async run() {
            // Seam real: events/messageCreate (AutoMod) com delete() falhando.
            const world = freshWorld();
            const { guildA } = world;
            const settings = {
                prefix: '!', modules: { automod: true },
                automod: { blockInvites: true }, trust: { enabled: false },
                logs: { enabled: true, channelId: guildA.channels.logs.id },
            };
            const fakeDb = { getAfk: () => null, removeAfk: () => {} };
            const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => settings };
            const cleanup = injectMocks(
                { '../dist/core/database': fakeDb, '../dist/core/config': config },
                ['../dist/core/embed', '../dist/core/logs', '../dist/core/cooldown', '../dist/events/messageCreate'],
            );
            try {
                const handler = require('../dist/events/messageCreate');
                const dms = [];
                const logSent = [];
                guildA.channels.logs.send = async (p) => { logSent.push(p); return { id: 'log-1' }; };
                const client = {
                    user: { tag: 'bot#0001' },
                    guilds: { fetch: async () => guildA.guild },
                    channels: { fetch: async (id) => (id === guildA.channels.logs.id ? guildA.channels.logs : null) },
                };
                const member = guildA.members.member;
                const message = {
                    author: { bot: false, id: member.id, tag: member.user.tag, send: async (p) => { dms.push(p.embeds[0].data.description); } },
                    guild: guildA.guild, guildId: guildA.guild.id,
                    member: { id: member.id, permissions: { has: () => false } },
                    content: 'discord.gg/convite proibido',
                    mentions: { users: new Map() },
                    delete: async () => { throw Object.assign(new Error('Missing Access'), { code: 50013 }); },
                    reply: async () => {},
                };
                await handler.execute(message, client);
                if (!dms.length || /foi removida/i.test(dms[0])) throw new Error('DM não deveria afirmar remoção quando delete() falhou');
                if (!/não consegui remov/i.test(dms[0])) throw new Error('DM deveria explicar a falha de remoção');
                const logText = JSON.stringify(logSent);
                if (!logText.includes('AutoMod')) throw new Error('canal de logs da guild deveria ser alertado');
                return { observed: 'AutoMod sem permissão de apagar: sem falsa confirmação + alerta no canal de logs' };
            } finally { cleanup(); freshModule('../dist/events/messageCreate'); }
        },
    },
    {
        id: 'SYN-ACK', classification: 'synthetic', guild: 'A',
        async run() {
            const world = freshWorld();
            const { sim, guildA } = world;
            const make = () => makeInteraction(sim, {
                guild: guildA.guild, user: guildA.members.member.user,
                channel: guildA.channels.config, kind: 'chatInput',
            });
            const late = make();
            sim.clock.advance(3001);
            let expired = false;
            try { await late.reply({ content: 'tarde' }); } catch (e) { expired = e.code === 10062; }
            if (!expired) throw new Error('reply após 3 s sem ack deveria falhar (10062)');
            const ok = make();
            await ok.deferReply();
            sim.clock.advance(10000);
            if (!assertAckWithinDeadline(sim, ok)) throw new Error('deferReply deveria manter a janela aberta');
            return { observed: 'ack em 3 s exigido e enforced nos métodos; deferReply abre a janela (10062 modelado)' };
        },
    },
    {
        id: 'SYN-CLEANUP', classification: 'synthetic', guild: 'A',
        async run() {
            const own = buildTwoGuildWorld({ intents: ['Guilds'] });
            const plan = executeCleanup(own.sim, { authorize: false });
            if (!plan.dryRun || plan.removed !== 0) throw new Error('cleanup sem autorização deve ser dry-run');
            if (!own.guildA.guild.channels.size) throw new Error('dry-run não deveria remover nada');
            const done = executeCleanup(own.sim, { authorize: true });
            if (done.removed !== done.planned) throw new Error(`cleanup removeu ${done.removed}/${done.planned}`);
            return { observed: `dry-run lista ${plan.planned} recursos; execução remove todos os marcados qaCreated` };
        },
    },
];

function allIntScenarios() {
    const byId = new Map(SYNTHETIC_SCENARIOS.map(s => [s.id, s]));
    return Object.entries(INT_CLASSIFICATIONS).map(([id, classification]) => {
        const exec = byId.get(id);
        if (exec) return { ...exec, classification: 'synthetic' };
        const real = classification === 'real-automatable';
        return {
            id, classification,
            status: 'NOT_RUN',
            observed: real
                ? 'preparado; aguarda aplicação/guild de teste + autorização específica de execução'
                : 'classificado como sintético; executor dedicado ainda não implementado no QA Engine',
        };
    });
}

function createScenarioContext() {
    const world = freshWorld();
    const store = createStore(':memory:');
    return { sim: world.sim, world, store, clock: world.sim.clock };
}

module.exports = { INT_CLASSIFICATIONS, SYNTHETIC_SCENARIOS, createScenarioContext, allIntScenarios };
