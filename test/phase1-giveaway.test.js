const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createStore } = require('../dist/core/store');

function inject(mocks) {
    for (const [name, exports] of Object.entries(mocks)) require.cache[require.resolve(name)] = { exports };
    // embed.js captura config no load: forçar reload para não vazar mocks entre testes.
    delete require.cache[require.resolve('../dist/core/embed')];
    return () => {
        for (const name of Object.keys(mocks)) delete require.cache[require.resolve(name)];
        delete require.cache[require.resolve('../dist/core/embed')];
    };
}
function fresh(path) { delete require.cache[require.resolve(path)]; }

function member(id) {
    return {
        id, permissionsIn: () => ({ has: () => true }),
        roles: { highest: { comparePositionTo: () => 1 } },
    };
}

test('giveaway create is blocked when the giveaway module is disabled', async () => {
    let scheduled = 0;
    const sent = [];
    const db = { scheduleGiveaway: () => { scheduled++; return true; } };
    const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => ({ modules: { giveaway: false } }) };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': config });
    fresh('../dist/modules/giveaway/index');
    try {
        const { comandoCriar } = require('../dist/modules/giveaway');
        const channel = {
            id: 'chan', guildId: 'guild',
            send: async (payload) => { sent.push(payload); return { id: 'msg-1', delete: async () => {} }; },
        };
        const guild = {
            id: 'guild', ownerId: 'owner',
            roles: { fetch: async () => new Map() },
            members: { fetch: async ({ user }) => member(user), fetchMe: async () => member('bot') },
            channels: { fetch: async () => channel },
        };
        const replies = [];
        await comandoCriar.execute({ interaction: {
            guild, guildId: 'guild', channel, channelId: 'chan', user: { id: 'mod' },
            options: {
                getString: (n) => ({ premio: 'Prêmio', tempo: '1h' })[n],
                getInteger: () => 1,
            },
            deferReply: async () => {}, editReply: async r => { replies.push(r.content || r.embeds?.[0]?.data?.description || ''); },
        } });
        assert.equal(sent.length, 0, 'no giveaway message sent while module disabled');
        assert.equal(scheduled, 0, 'no giveaway scheduled while module disabled');
        assert.match(replies.join('\n'), /desativado/i);
    } finally { cleanup(); fresh('../dist/modules/giveaway/index'); }
});

test('giveaway entry button is blocked when the giveaway module is disabled', async () => {
    let entries = 0;
    const gw = { id: 7, ended: 0, ends_at: Date.now() + 60000 };
    const db = {
        getGiveawayByMessage: () => gw,
        hasEntry: () => false,
        enterGiveaway: () => { entries++; return { changes: 1 }; },
    };
    const config = { embedColor: '#102C30', emoji: '🌀', forGuild: () => ({ modules: { giveaway: false } }) };
    const cleanup = inject({ '../dist/core/database': db, '../dist/core/config': config });
    fresh('../dist/events/interactionCreate');
    try {
        const handler = require('../dist/events/interactionCreate');
        const replies = [];
        await handler.execute({
            guildId: 'guild', channelId: 'chan', user: { id: 'user-1' },
            message: { id: 'msg-1' },
            isChatInputCommand: () => false, isStringSelectMenu: () => false, isButton: () => true,
            customId: 'giveaway:participar',
            reply: async (r) => { replies.push(r.content); },
        }, {});
        assert.equal(entries, 0, 'no entry recorded while module disabled');
        assert.match(replies.join('\n'), /desativado/i);
    } finally { cleanup(); fresh('../dist/events/interactionCreate'); }
});

function seedGiveaway(db) {
    db.scheduleGiveaway({
        id: 'job-gw-1', guildId: 'guild', channelId: 'chan', messageId: 'msg-1',
        prize: 'Prêmio', winners: 1, endsAt: Date.now() + 60000, hostId: 'host',
    });
    db.enterGiveaway(1, 'entrant-a');
    return db.getGiveawayByMessage('guild', 'chan', 'msg-1');
}

test('giveaway finish marks a terminal state when the channel was deleted', async () => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db });
    fresh('../dist/modules/giveaway/index');
    try {
        const gw = seedGiveaway(db);
        const { encerrarSorteio } = require('../dist/modules/giveaway');
        const client = {
            user: { id: 'bot' },
            channels: { fetch: async () => { throw Object.assign(new Error('Unknown Channel'), { code: 10003 }); } },
        };
        assert.equal(await encerrarSorteio(client, gw), 'stale');
        assert.equal(db.getGiveawayByMessage('guild', 'chan', 'msg-1').ended, 1, 'terminal state recorded');
    } finally { cleanup(); fresh('../dist/modules/giveaway/index'); db.raw.close(); }
});

test('giveaway finish marks a terminal state when the message was deleted', async () => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db });
    fresh('../dist/modules/giveaway/index');
    try {
        const gw = seedGiveaway(db);
        const { encerrarSorteio } = require('../dist/modules/giveaway');
        const client = {
            user: { id: 'bot' },
            channels: { fetch: async () => ({
                isTextBased: () => true, guildId: 'guild',
                messages: { fetch: async () => { throw Object.assign(new Error('Unknown Message'), { code: 10008 }); } },
            }) },
        };
        assert.equal(await encerrarSorteio(client, gw), 'stale');
        assert.equal(db.getGiveawayByMessage('guild', 'chan', 'msg-1').ended, 1);
    } finally { cleanup(); fresh('../dist/modules/giveaway/index'); db.raw.close(); }
});

test('giveaway finish is idempotent: already ended gives stale without editing again', async () => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db });
    fresh('../dist/modules/giveaway/index');
    try {
        const gw = seedGiveaway(db);
        db.endGiveaway(gw.id);
        const endedRow = db.getGiveawayByMessage('guild', 'chan', 'msg-1'); // scheduler relê a linha
        let edits = 0;
        const client = {
            user: { id: 'bot' },
            channels: { fetch: async () => ({
                isTextBased: () => true, guildId: 'guild',
                messages: { fetch: async () => ({ author: { id: 'bot' }, edit: async () => { edits++; } }) },
            }) },
        };
        const { encerrarSorteio } = require('../dist/modules/giveaway');
        assert.equal(await encerrarSorteio(client, endedRow), 'stale');
        assert.equal(edits, 0);
    } finally { cleanup(); fresh('../dist/modules/giveaway/index'); db.raw.close(); }
});

test('giveaway finish announces the same deterministic winners on a re-run after a crash between edit and persist', async () => {
    const db = createStore(':memory:');
    const cleanup = inject({ '../dist/core/database': db });
    fresh('../dist/modules/giveaway/index');
    try {
        const gw = seedGiveaway(db);
        const edits = [];
        const client = {
            user: { id: 'bot' },
            channels: { fetch: async () => ({
                isTextBased: () => true, guildId: 'guild',
                messages: { fetch: async () => ({ author: { id: 'bot' }, edit: async (p) => { edits.push(p); } }) },
            }) },
        };
        const { encerrarSorteio } = require('../dist/modules/giveaway');
        await encerrarSorteio(client, gw);
        // Simulate crash after edit but before persist: ended flag lost.
        db.raw.prepare('UPDATE giveaways SET ended=0 WHERE id=?').run(gw.id);
        await encerrarSorteio(client, { ...gw, ended: 0 });
        assert.equal(edits.length, 2);
        // Embeds incluem timestamp de criação; o conteúdo sorteado é que deve ser idêntico.
        assert.equal(edits[0].embeds[0].data.description, edits[1].embeds[0].data.description, 'same winners announced on re-run (deterministic draw)');
        assert.equal(edits[0].embeds[0].data.title, edits[1].embeds[0].data.title);
        assert.equal(db.getGiveawayByMessage('guild', 'chan', 'msg-1').ended, 1);
    } finally { cleanup(); fresh('../dist/modules/giveaway/index'); db.raw.close(); }
});
