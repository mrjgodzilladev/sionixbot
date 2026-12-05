const { createJobRunner } = require('./job-runner');
const { startJobLoop } = require('./job-loop');
const db = require('./database');
const { base } = require('./embed');

let stopLoop;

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
    return 'review_required';
}

module.exports = {
    perform,
    iniciar(client) {
        if (stopLoop) return;
        const runner = createJobRunner({ store: db, perform: (job, payload) => perform(client, job, payload) });
        stopLoop = startJobLoop(runner, () => process.emitWarning('Falha no armazenamento do agendador.'));
    },
    async parar() {
        await stopLoop?.();
        stopLoop = undefined;
    },
};
