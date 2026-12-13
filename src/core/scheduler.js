const { createJobRunner } = require('./job-runner');
const { startJobLoop } = require('./job-loop');
const db = require('./database');
const { base } = require('./embed');
const { recordModerationAudit } = require('./moderation-audit');
const { logModeracao } = require('./logs');

let stopLoop;

// Alerta restrito à equipe (canal de logs da guild, se configurado): uma vez
// por estado terminal e no máximo um por guild+ação a cada 60 s (agregação
// simples anti-spam em expirações em massa).
const lastAlertAt = new Map();
async function alertar(client, guildId, acao, targetId, motivo) {
    const key = `${guildId}:${acao}`;
    const now = Date.now();
    if (now - (lastAlertAt.get(key) || 0) < 60_000) return;
    lastAlertAt.set(key, now);
    try {
        await logModeracao(client, {
            guildId, acao, moderador: client.user, alvo: { tag: String(targetId) }, motivo,
        });
    } catch { /* canal de logs é best-effort */ }
}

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
    if (payload.softbanRecovery) {
        // Recuperação de softban: só desbane se o banimento atual ainda for
        // exatamente o da operação original. Se outro moderador mudou o ban,
        // não reverte a punição posterior — pede revisão manual.
        if (!ban) {
            // Ban ainda não visível pode ser corrida com o comando em voo
            // (ban lento) — nunca cancelar de imediato: tentar de novo com
            // backoff. Só na última tentativa vira revisão manual auditada.
            if (job.attempts >= 5) {
                recordModerationAudit(db, {
                    guildId: job.guild_id, moderatorId: payload.moderatorId, targetId: payload.userId,
                    action: 'softban-review', reason: 'Ban não localizado na recuperação (possível desbanimento externo); revisão manual recomendada',
                });
                await alertar(client, job.guild_id, 'Softban: revisão manual', payload.userId, 'Ban não localizado na recuperação do softban. Verifique manualmente.');
                return 'review_required';
            }
            throw Object.assign(new Error('Ban ainda não confirmado para recuperação de softban'), { status: 503 });
        }
        if (ban.reason !== payload.banReason) {
            recordModerationAudit(db, {
                guildId: job.guild_id, moderatorId: payload.moderatorId, targetId: payload.userId,
                action: 'softban-review', reason: 'Ban alterado por outro moderador; recuperação não desbana',
            });
            await alertar(client, job.guild_id, 'Softban: revisão manual', payload.userId, 'Outro moderador alterou o ban durante o softban; a recuperação não desbana. Verifique manualmente.');
            return 'review_required';
        }
        try {
            await guild.members.unban(payload.userId, 'Softban concluído (recuperação automática)');
        } catch (error) {
            // 10026: outro caminho já desbaniu concorrentemente — objetivo cumprido.
            if (error.code !== 10026) throw error;
        }
        recordModerationAudit(db, {
            guildId: job.guild_id, moderatorId: payload.moderatorId, targetId: payload.userId,
            action: 'softban-unban', reason: payload.motivo || 'Recuperação de softban',
        });
        return 'softban_recovered';
    }
    if (!ban || ban.reason !== payload.banReason) return 'stale';
    return 'review_required';
}

module.exports = {
    perform,
    iniciar(client) {
        if (stopLoop) return;
        require('./store').setLeaseFailureHandler((dying) => {
            for (const job of dying) {
                void alertar(client, job.guild_id, 'Job falhou (lease)', job.id, `Tarefa ${job.kind} exausta por leases expirados. Verifique no Studio.`);
            }
        });
        const runner = createJobRunner({
            store: db,
            perform: (job, payload) => perform(client, job, payload),
            onFailed: (job, outcome) => {
                let targetId = job.id;
                try { targetId = JSON.parse(job.payload)?.userId || job.id; } catch { /* mantém o id do job */ }
                void alertar(client, job.guild_id, 'Job falhou', targetId, `Tarefa ${job.kind} exausta após retentativas (${outcome}). Verifique no Studio.`);
            },
        });
        stopLoop = startJobLoop(runner, () => process.emitWarning('Falha no armazenamento do agendador.'));
    },
    async parar() {
        require('./store').setLeaseFailureHandler(null);
        await stopLoop?.();
        stopLoop = undefined;
    },
};
