const { randomUUID } = require('node:crypto');
const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, aviso, safeReply } = require('../../core/embed');
const { revalidarAcao, precisaPermissao, precisaBotPermissao, podePunir, resolverMembro } = require('../../core/permissions');
const { confirmar } = require('../../core/confirm');
const { finalizeModeration, auditNote } = require('../../core/moderation-audit');
const { aguardar } = require('../../core/cooldown');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação', exemplo: '!softban @fulano spam',
    data: new SlashCommandBuilder().setName('softban').setDescription('Bane e desbane (limpa msgs)').addUserOption(o => o.setName('membro').setDescription('Quem?').setRequired(true)).addStringOption(o => o.setName('motivo').setDescription('Por quê?').setRequired(false)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!await aguardar(ctx, 'softban', 3000)) return;

        if (isSlash) await interaction.deferReply({ flags: 64 });

        if (!precisaPermissao(ctx, 'BanMembers') || !precisaBotPermissao(ctx, 'BanMembers')) return;

        let alvo = isSlash ? await resolverMembro(ctx, interaction.options.getUser('membro').id) : await resolverMembro(ctx, args[0]);
        const motivo = isSlash ? (interaction.options.getString('motivo') || 'Não informado') : (args.slice(1).join(' ') || 'Não informado');
        if (!podePunir(ctx, alvo)) return;

        if (!(await confirmar(ctx, `Softban **${alvo.user.tag}**?\n**Motivo:** ${motivo}`))) return;

        const action = await revalidarAcao(ctx, 'BanMembers', alvo.id);
        if (!action?.target) return;
        alvo = action.target;

        const moderator = isSlash ? interaction.user : message.author;
        const reason = `SionixBot softban ${randomUUID()}: ${motivo.slice(0, 350)}`;
        // Recuperação durável agendada ANTES do ban: se o processo cair ou o
        // desbanimento imediato falhar, o job verifica o marcador do ban e
        // conclui (ou pede revisão se outro moderador tiver mudado o ban).
        // Graça de 60 s no due_at: o loop não pode reivindicar o job antes de
        // o ban existir nem correr com o desbanimento imediato deste comando
        // (corrida loop×comando — auditoria V4 ALTO-01).
        const recoveryId = randomUUID();
        if (!db.enqueueJob(recoveryId, alvo.guild.id, 'tempban', {
            userId: alvo.id, banReason: reason, softbanRecovery: true, moderatorId: moderator.id, motivo,
        }, Date.now() + 60_000)) {
            return safeReply(ctx, { embeds: [erro('O limite de agendamentos foi atingido. O softban não foi aplicado.')] });
        }
        try {
            await alvo.ban({ reason, deleteMessageSeconds: 604800 });
        } catch (err) {
            // Resultado desconhecido: o ban pode ter aterrissado no Discord
            // apesar do erro local. Conferir o estado real UMA vez:
            // - marcador presente → ban aplicado, segue o fluxo;
            // - ban ausente (10026) → nunca aterrissou: cancela e erra;
            // - conferência falhou E erro original é de resultado desconhecido
            //   (rede/5xx/timeout) → MANTER o job (a recuperação resolve depois);
            // - erro definitivo (permissão) → cancela e erra.
            const networkCodes = ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN', 'ENOTFOUND', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT'];
            const unknownResult = (err.status >= 500)
                || networkCodes.includes(err.code) || networkCodes.includes(err.cause?.code)
                || ['AbortError', 'TimeoutError'].includes(err.name) || ['AbortError', 'TimeoutError'].includes(err.cause?.name);
            const probe = await alvo.guild.bans.fetch({ user: alvo.id, force: true }).catch(e => e);
            const landed = !(probe instanceof Error) && probe?.reason === reason;
            const fetchFailed = probe instanceof Error && probe.code !== 10026;
            if (!landed && fetchFailed && unknownResult) {
                db.rescheduleJob?.(alvo.guild.id, recoveryId, Date.now() + 60_000);
                await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
                    targetId: alvo.id, action: 'softban-unconfirmed', reason: motivo, moderatorUser: moderator, targetUser: alvo.user, extra: 'Resultado externo desconhecido; recuperação mantida' });
                return safeReply(ctx, { embeds: [aviso('Não consegui confirmar se o banimento do softban foi aplicado (falha de rede). A recuperação automática foi mantida e vai verificar o estado real; confira o usuário na lista de banidos antes de repetir a ação.')] });
            }
            if (!landed) {
                db.cancelJob(alvo.guild.id, recoveryId);
                return safeReply(ctx, { embeds: [erro(`Erro no softban: \`${err.message}\``)] });
            }
        }
        // Ban confirmado: reancorar a graça a partir DAQUI (não do enqueue).
        // Se a chamada de ban demorar (rate-limit), o loop não reivindica o
        // job antes de o ban existir (reauditoria V4 A1).
        db.rescheduleJob?.(alvo.guild.id, recoveryId, Date.now() + 60_000);
        // O ban já foi aplicado no Discord a partir daqui.
        let outcome = 'pending';
        try {
            const ban = await alvo.guild.bans.fetch({ user: alvo.id, force: true });
            if (ban.reason !== reason) {
                outcome = 'changed';
            } else {
                try {
                    await alvo.guild.members.unban(alvo.id, 'Softban concluído');
                } catch (unbanError) {
                    if (unbanError.code !== 10026) throw unbanError; // 10026: já desbanido concorrentemente
                }
                outcome = 'done';
                db.cancelJob(alvo.guild.id, recoveryId);
            }
        } catch {
            outcome = 'pending';
        }
        if (outcome === 'done') {
            await alvo.send({ embeds: [erro(`Você levou um softban em **${alvo.guild.name}**.`)] }).catch(() => {});
            const audit = await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
                targetId: alvo.id, action: 'softban', reason: motivo, moderatorUser: moderator, targetUser: alvo.user });
            const note = auditNote(audit);
            return safeReply(ctx, { embeds: [sucesso(`**${alvo.user.tag}** levou softban.\n**Motivo:** ${motivo}${note}`)] });
        }
        if (outcome === 'changed') {
            db.cancelJob(alvo.guild.id, recoveryId);
            await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
                targetId: alvo.id, action: 'softban', reason: `${motivo} (ban alterado durante a operação)`,
                moderatorUser: moderator, targetUser: alvo.user, extra: 'Revisão manual necessária' });
            return safeReply(ctx, { embeds: [erro('O ban atual mudou durante o softban. Confira a punição no Discord.')] });
        }
        // Antes de afirmar qualquer coisa ao moderador, conferir o estado real
        // do job de recuperação (pode ter concluído ou sido cancelado).
        const recoveryJob = db.getJob?.(recoveryId);
        // R1 (reauditoria): 'done' também carrega outcome 'review_required'
        // (usuário continua banido) — sucesso só com 'softban_recovered'.
        if (recoveryJob?.status === 'done' && recoveryJob.outcome === 'softban_recovered') {
            await alvo.send({ embeds: [erro(`Você levou um softban em **${alvo.guild.name}**.`)] }).catch(() => {});
            const audit = await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
                targetId: alvo.id, action: 'softban', reason: motivo, moderatorUser: moderator, targetUser: alvo.user });
            return safeReply(ctx, { embeds: [sucesso(`**${alvo.user.tag}** levou softban.\n**Motivo:** ${motivo}${auditNote(audit)}`)] });
        }
        if (recoveryJob && recoveryJob.status !== 'pending') {
            await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
                targetId: alvo.id, action: 'softban', reason: `${motivo} (desbanimento falhou; recuperação inativa: ${recoveryJob.status})`,
                moderatorUser: moderator, targetUser: alvo.user, extra: 'Desbanimento manual necessário' });
            return safeReply(ctx, { embeds: [erro(`**${alvo.user.tag}** foi banido pelo softban e o desbanimento imediato falhou. A recuperação automática **não está ativa** (estado: ${recoveryJob.status}), então o usuário continua banido. Desbana manualmente ou refaça o softban. Motivo: ${motivo}`)] });
        }
        await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
            targetId: alvo.id, action: 'softban', reason: `${motivo} (desbanimento pendente de recuperação)`,
            moderatorUser: moderator, targetUser: alvo.user, extra: 'Recuperação automática agendada' });
        return safeReply(ctx, { embeds: [aviso(`**${alvo.user.tag}** foi banido pelo softban, mas o desbanimento falhou e ficou **pendente**. Uma recuperação automática verificada foi agendada: se o banimento continuar igual, ela conclui o softban; se outro moderador mudar o ban, ela não desbana e marca para revisão manual. Acompanhe em Histórico/Fila. Motivo: ${motivo}`)] });
    },
};