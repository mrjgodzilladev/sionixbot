const { createJobRunner } = require('./job-runner');
const db = require('./database');
const { base } = require('./embed');

let timer;
let runner;
let stopped = true;

async function perform(client, job, payload) {
    if (job.kind === 'reminder') {
        const user = await client.users.fetch(payload.userId);
        await user.send({ embeds: [base({ titulo: '⏰ Lembrete', descricao: payload.message.slice(0, 2000) })] });
        return;
    }
    if (job.kind === 'giveaway') {
        const giveaway = db.getGiveawayByMessage(job.guild_id, payload.channelId, payload.messageId);
        if (!giveaway || giveaway.ended) return;
        return require('../modules/giveaway').encerrarSorteio(client, giveaway);
    }
    const guild = await client.guilds.fetch(job.guild_id).catch(error => {
        if ([10004, 50001].includes(error.code)) return null;
        throw error;
    });
    if (!guild) return 'stale';
    if (!guild.available) throw Object.assign(new Error('Servidor indisponível'), { status: 503 });
    const ban = await guild.bans.fetch({ user: payload.userId, force: true }).catch(error => {
        if (error.code === 10026) return null;
        throw error;
    });
    if (!ban || ban.reason !== payload.banReason) return 'stale';
    await guild.members.unban(payload.userId, 'Tempban SionixBot expirado');
}

module.exports = {
    perform,
    iniciar(client) {
        if (!stopped) return;
        stopped = false;
        runner = createJobRunner({ store: db, perform: (job, payload) => perform(client, job, payload) });
        async function loop() {
            try {
                await runner.tick();
            } catch {
                process.emitWarning('Falha no armazenamento do agendador.');
            } finally {
                if (!stopped) timer = setTimeout(loop, 500).unref();
            }
        }
        void loop();
    },
    async parar() {
        stopped = true;
        clearTimeout(timer);
        timer = undefined;
        await runner?.drain();
    },
};
