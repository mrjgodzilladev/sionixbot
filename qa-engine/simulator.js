'use strict';

const { PermissionFlagsBits, ChannelType } = require('discord.js');
const { FakeClock } = require('./clock');

// Simulador determinístico de Discord para QA (100% offline).
// Modela o que importa para o produto: hierarquia de cargos, permissões
// efetivas por canal (overwrites), intents (conteúdo/membros/presença),
// falhas/latências injetáveis de REST e o ack de interações em 3 s.

function permissionName(flag) {
    for (const [name, value] of Object.entries(PermissionFlagsBits)) {
        if (value === flag) return name;
    }
    return String(flag);
}

class PermissionSet {
    constructor(names = []) {
        this.names = new Set(names);
    }

    has(flag) {
        if (this.names.has('Administrator')) return true;
        if (Array.isArray(flag)) return flag.every(f => this.has(f));
        return this.names.has(permissionName(flag)) || this.names.has(flag);
    }

    add(...names) {
        for (const n of names) this.names.add(n);
        return this;
    }

    delete(nameOrFlag) {
        this.names.delete(typeof nameOrFlag === 'string' ? nameOrFlag : permissionName(nameOrFlag));
        return this;
    }

    [Symbol.iterator]() {
        return this.names[Symbol.iterator]();
    }
}

class IdFactory {
    constructor() { this.seq = 0; }

    next() {
        this.seq += 1;
        return String(100000000000000000n + BigInt(this.seq * 137));
    }
}

class Simulator {
    constructor({ clock = new FakeClock(), intents = ['Guilds'] } = {}) {
        this.clock = clock;
        this.intents = new Set(intents);
        this.ids = new IdFactory();
        this.guilds = new Map();
        this.failures = new Map(); // chave "alvo.método" -> fila de erros
        this.latencies = new Map();
        this.createdResources = []; // {kind, guildId, id, qaCreated:true}
        this.sentMessages = [];
    }

    failNext(target, error) {
        const queue = this.failures.get(target) || [];
        queue.push(error);
        this.failures.set(target, queue);
    }

    setLatency(target, ms) {
        this.latencies.set(target, ms);
    }

    async gate(target) {
        // Latência injetada usa timers REAIS (não o FakeClock): determinismo
        // vale para ids/ordens/estados, não para tempos de parede.
        const latency = this.latencies.get(target) || 0;
        if (latency) await new Promise(resolve => setTimeout(resolve, latency));
        const queue = this.failures.get(target);
        if (queue?.length) throw queue.shift();
    }

    registerCreated(kind, guildId, id, ref = null) {
        this.createdResources.push({ kind, guildId, id, qaCreated: true, ref });
    }

    createGuild({ name, ownerId }) {
        const guild = new FakeGuild(this, { name, ownerId });
        this.guilds.set(guild.id, guild);
        return guild;
    }

    messageContentFor(authorId, content) {
        // Sem MessageContent, o Gateway entrega content vazio (exceto msgs do próprio bot).
        if (!this.intents.has('MessageContent') && authorId !== this.botId) return '';
        return content;
    }

    makeMessage({ guildId, authorId, channelId, content = '' }) {
        return {
            id: this.ids.next(), guildId, channelId, authorId,
            content: this.messageContentFor(authorId, content),
            createdAt: this.clock.now(),
        };
    }

    interactionAckExpired(interaction) {
        return !interaction.acknowledged && this.clock.now() - interaction.createdAt > 3000;
    }
}

class FakeRole {
    constructor(sim, guildId, { id, name, position = 0, managed = false, permissions = [] }) {
        this.id = id || sim.ids.next();
        this.name = name;
        this.position = position;
        this.managed = managed;
        this.guildId = guildId;
        this.permissions = new PermissionSet([...permissions].map(permissionName));
        this.comparePositionTo = (other) => {
            const diff = this.position - (other?.position ?? 0);
            if (diff !== 0) return Math.sign(diff);
            // Desempate por snowflake invertido (semântica real do discord.js:
            // Number(BigInt(other.id) - BigInt(this.id))).
            try {
                const d = BigInt(other?.id ?? 0) - BigInt(this.id);
                return d > 0n ? 1 : d < 0n ? -1 : 0;
            } catch { return 0; }
        };
    }
}

class MemberCollection extends Map {
    filter(fn) {
        const out = new MemberCollection();
        for (const [k, v] of this) if (fn(v, k, this)) out.set(k, v);
        return out;
    }

    find(fn) {
        for (const v of this.values()) if (fn(v)) return v;
        return undefined;
    }

    first() {
        return this.values().next().value;
    }
}

// Gerenciador de overwrites no formato consumido pelo produto:
// .cache.get(id) -> {allow:Set<names>, deny:Set<names>}, .fetch(id), .edit(id,{SendMessages})
class OverwriteManager extends Map {
    constructor(channel) {
        super();
        this.channel = channel;
        this.cache = this;
    }

    setOverwrite(targetId, { allow = [], deny = [] } = {}) {
        const entry = {
            allow: new PermissionSet([...allow].map(permissionName)),
            deny: new PermissionSet([...deny].map(permissionName)),
        };
        this.set(targetId, entry);
        return entry;
    }

    async fetch(id) {
        const entry = this.get(id);
        if (!entry) throw Object.assign(new Error('Unknown Role'), { code: 10011 });
        return entry;
    }

    async edit(id, values = {}) {
        await this.channel.sim.gate(`${this.channel.guildId}.permissionOverwrites.edit`);
        let entry = this.get(id);
        if (!entry) {
            entry = { allow: new PermissionSet(), deny: new PermissionSet() };
            this.set(id, entry);
        }
        if ('SendMessages' in values) {
            entry.deny.delete('SendMessages');
            entry.allow.delete('SendMessages');
            if (values.SendMessages === true) entry.allow.add('SendMessages');
            if (values.SendMessages === false) entry.deny.add('SendMessages');
        }
        return entry;
    }
}

class FakeMember {
    constructor(sim, guild, { id, username, bot = false, roles = [] }) {
        this.sim = sim;
        this.guild = guild;
        this.id = id || sim.ids.next();
        this.user = { id: this.id, username: username || `user-${this.id.slice(-4)}`, tag: `${username || 'user'}#0001`, bot };
        this._roleIds = new Set(roles);
        this.presence = sim.intents.has('GuildPresences') ? { status: 'online' } : null;
        this.roleCache = {
            has: (roleId) => this._roleIds.has(roleId),
            get: (roleId) => guild.roles.get(roleId),
        };
        const self = this;
        const resolveRole = (roleOrId) => {
            const role = typeof roleOrId === 'string' ? guild.roles.get(roleOrId) : roleOrId;
            if (!role) throw Object.assign(new Error('Unknown Role'), { code: 10011 });
            return role;
        };
        const assertBotHierarchy = (role) => {
            // Cargos gerenciados (integração/bot) não são atribuíveis manualmente.
            if (role.managed) throw Object.assign(new Error('Missing Permissions'), { code: 50013 });
            const bot = guild.members.get(sim.botId);
            if (!bot) throw Object.assign(new Error('Missing Access'), { code: 50001 });
            if (!(bot.roles.highest.comparePositionTo(role) > 0)) {
                throw Object.assign(new Error('Missing Permissions'), { code: 50013 });
            }
        };
        this.roles = {
            cache: this.roleCache,
            add: async (roleInput) => { const role = resolveRole(roleInput); assertBotHierarchy(role); self._roleIds.add(role.id); },
            remove: async (roleInput) => { const role = resolveRole(roleInput); assertBotHierarchy(role); self._roleIds.delete(role.id); },
            get highest() {
                let best = guild.everyoneRole;
                for (const roleId of self._roleIds) {
                    const role = guild.roles.get(roleId);
                    if (role && role.comparePositionTo(best) > 0) best = role;
                }
                return best;
            },
        };
        this.actions = [];
    }

    basePermissions() {
        const set = new PermissionSet();
        const everyone = this.guild.everyoneRole;
        if (everyone) for (const name of everyone.permissions.names) set.add(name);
        for (const roleId of this._roleIds) {
            const role = this.guild.roles.get(roleId);
            if (role) for (const name of role.permissions.names) set.add(name);
        }
        return set;
    }

    get permissions() {
        if (this.id === this.guild.ownerId) return new PermissionSet(['Administrator']);
        return this.basePermissions();
    }

    permissionsIn(channel) {
        // Dono do servidor tem todas (semântica do discord.js).
        if (this.id === this.guild.ownerId) return new PermissionSet(['Administrator']);
        const base = this.basePermissions();
        if (base.has('Administrator')) return base;
        const effective = new PermissionSet([...base.names]);
        const overwrites = channel?.permissionOverwrites?.cache || channel?.permissionOverwrites;
        if (overwrites?.get) {
            // Ordem real: @everyone → agregação de cargos (deny remove, allow
            // adiciona, independente da ordem) → membro.
            const applyDenyAllow = (ow) => {
                if (!ow) return;
                for (const name of ow.deny) effective.names.delete(name);
                for (const name of ow.allow) effective.names.add(name);
            };
            applyDenyAllow(overwrites.get(this.guild.id));
            const denyUnion = new Set();
            const allowUnion = new Set();
            for (const roleId of this._roleIds) {
                const ow = overwrites.get(roleId);
                if (!ow) continue;
                for (const n of ow.deny) denyUnion.add(n);
                for (const n of ow.allow) allowUnion.add(n);
            }
            for (const name of denyUnion) effective.names.delete(name);
            for (const name of allowUnion) effective.names.add(name);
            applyDenyAllow(overwrites.get(this.id));
        }
        return effective;
    }

    async ban(opts) {
        await this.sim.gate(`${this.guild.id}.ban`);
        this.actions.push({ type: 'ban', opts });
        if (this.guild.bans instanceof Map) this.guild.bans.set(this.id, { reason: opts?.reason || null, user: { id: this.id } });
    }

    async kick(reason) {
        await this.sim.gate(`${this.guild.id}.kick`);
        this.actions.push({ type: 'kick', reason });
        this.guild.members.delete(this.id);
    }

    async timeout(ms, reason) {
        await this.sim.gate(`${this.guild.id}.timeout`);
        this.actions.push({ type: 'timeout', ms, reason });
        this.timedOutUntil = this.sim.clock.now() + (ms || 0);
    }

    async send(payload) {
        await this.sim.gate(`${this.guild.id}.dm`);
        this.actions.push({ type: 'dm', payload });
        return { id: this.sim.ids.next() };
    }
}

class FakeChannel {
    constructor(sim, guild, { id, name, type = ChannelType.GuildText }) {
        this.sim = sim;
        this.guild = guild;
        this.guildId = guild.id;
        this.id = id || sim.ids.next();
        this.name = name;
        this.type = type;
        this.permissionOverwrites = new OverwriteManager(this);
        this.sent = [];
        this.deleted = false;
    }

    isTextBased() {
        return this.type === ChannelType.GuildText;
    }

    async send(payload) {
        await this.sim.gate(`${this.guild.id}.channel.send`);
        const message = {
            id: this.sim.ids.next(), channelId: this.id, guildId: this.guild.id,
            author: { id: this.sim.botId },
            payload,
            edit: async (next) => { message.payload = next; },
            delete: async () => { message.deleted = true; },
        };
        this.sent.push(message);
        this.sim.sentMessages.push(message);
        return message;
    }

    async delete() {
        await this.sim.gate(`${this.guild.id}.channel.delete`);
        this.deleted = true;
        this.guild.channels.delete(this.id);
    }

    // API estilo discord.js usada pelo produto para mensagens de sorteio.
    get messages() {
        const channel = this;
        return {
            fetch: async (messageId) => {
                await channel.sim.gate(`${channel.guildId}.messages.fetch`);
                const found = channel.sent.find(m => m.id === messageId);
                if (!found) throw Object.assign(new Error('Unknown Message'), { code: 10008 });
                return found;
            },
        };
    }
}

class FakeGuild {
    constructor(sim, { name, ownerId }) {
        this.sim = sim;
        this.id = sim.ids.next();
        this.name = name;
        this.ownerId = ownerId || sim.ids.next();
        this.roles = new Map();
        this.roles.cache = this.roles;
        this.members = new MemberCollection();
        this.members.cache = this.members;
        this.channels = new Map();
        this.channels.cache = this.channels;
        this.channels.create = async (opts = {}) => {
            await this.sim.gate(`${this.id}.channels.create`);
            const channel = this.addChannel({ name: opts.name, type: opts.type });
            for (const ow of opts.permissionOverwrites || []) {
                channel.permissionOverwrites.setOverwrite(ow.id, {
                    allow: (ow.allow || []).map(permissionName),
                    deny: (ow.deny || []).map(permissionName),
                });
            }
            return channel;
        };
        this.roles.create = async (opts = {}) => {
            await this.sim.gate(`${this.id}.roles.create`);
            return this.addRole(opts);
        };
        this.everyoneRole = new FakeRole(sim, this.id, { id: this.id, name: '@everyone', position: 0 });
        this.roles.set(this.id, this.everyoneRole);
        sim.registerCreated('guild', this.id, this.id, this);
    }

    addRole(opts) {
        const role = new FakeRole(this.sim, this.id, opts);
        this.roles.set(role.id, role);
        this.sim.registerCreated('role', this.id, role.id, role);
        return role;
    }

    addMember(opts) {
        const member = new FakeMember(this.sim, this, opts);
        this.members.set(member.id, member);
        return member;
    }

    addChannel(opts) {
        const channel = new FakeChannel(this.sim, this, opts);
        this.channels.set(channel.id, channel);
        this.sim.registerCreated('channel', this.id, channel.id, channel);
        return channel;
    }

    overwrite(channel, targetId, { allow = [], deny = [] } = {}) {
        channel.permissionOverwrites.setOverwrite(targetId, { allow, deny });
    }
}

function makeInteraction(sim, { guild, user, channel, kind = 'chatInput', customId = null, values = null, messageId = null, options = {} }) {
    const interaction = {
        guild, guildId: guild.id,
        channel, channelId: channel?.id,
        user, member: guild.members.get(user.id) || null,
        message: messageId ? { id: messageId, author: { id: sim.botId } } : null,
        customId, values,
        options: {
            getString: (n) => options[n] ?? null,
            getInteger: (n) => (typeof options[n] === 'number' ? options[n] : null),
            getBoolean: (n) => (typeof options[n] === 'boolean' ? options[n] : null),
            getUser: () => options._user || null,
            getRole: () => options._role || null,
            getChannel: () => options._channel || channel,
            getSubcommand: () => options._sub || null,
        },
        createdAt: sim.clock.now(),
        acknowledged: false,
        replies: [],
        isChatInputCommand: () => kind === 'chatInput',
        isButton: () => kind === 'button',
        isStringSelectMenu: () => kind === 'select',
        isModalSubmit: () => kind === 'modal',
        memberPermissions: null,
        async deferReply(payload = {}) {
            assertLive();
            if (interaction.acknowledged || interaction.replied || interaction.deferred) {
                throw Object.assign(new Error('Interaction already acknowledged'), { code: 40060 });
            }
            interaction.acknowledged = true;
            interaction.deferred = true;
            interaction.replies.push({ via: 'deferReply', payload });
        },
        async reply(payload) {
            assertLive();
            if (interaction.acknowledged || interaction.replied || interaction.deferred) {
                throw Object.assign(new Error('Interaction already acknowledged'), { code: 40060 });
            }
            interaction.acknowledged = true;
            interaction.replied = true;
            interaction.replies.push({ via: 'reply', payload });
            return { id: sim.ids.next(), channelId: channel?.id };
        },
        async editReply(payload) {
            assertLive();
            if (!interaction.deferred && !interaction.replied) {
                throw Object.assign(new Error('Interaction has not been acknowledged'), { code: 10062 });
            }
            interaction.acknowledged = true;
            interaction.replied = true;
            interaction.replies.push({ via: 'editReply', payload });
            return { id: interaction.message?.id || sim.ids.next(), channelId: channel?.id };
        },
        async followUp(payload) {
            assertLive();
            if (!interaction.acknowledged && !interaction.replied) {
                throw Object.assign(new Error('Interaction has not been acknowledged'), { code: 10062 });
            }
            interaction.replies.push({ via: 'followUp', payload });
            return {};
        },
    };
    const member = guild.members.get(user.id);
    interaction.memberPermissions = member ? member.permissionsIn(channel) : new PermissionSet();
    function assertLive() {
        if (!interaction.acknowledged && sim.clock.now() - interaction.createdAt > 3000) {
            throw Object.assign(new Error('Unknown interaction'), { code: 10062 });
        }
    }
    return interaction;
}

function assertAckWithinDeadline(sim, interaction) {
    if (sim.interactionAckExpired(interaction)) {
        throw Object.assign(new Error('Unknown interaction'), { code: 10062 });
    }
    return true;
}

module.exports = {
    Simulator, FakeClock, FakeGuild, FakeMember, FakeChannel, FakeRole,
    PermissionSet, makeInteraction, assertAckWithinDeadline, permissionName,
};
