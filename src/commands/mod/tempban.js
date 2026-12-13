const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { revalidarAcao, precisaPermissao, precisaBotPermissao, podePunir, resolverMembro } = require('../../core/permissions');
const { confirmar } = require('../../core/confirm');
const { finalizeModeration, auditNote } = require('../../core/moderation-audit');
const { aguardar } = require('../../core/cooldown');
const config = require('../../core/config');
const db = require('../../core/database');
const { randomUUID } = require('node:crypto');

module.exports = {
    categoria: 'Moderação', exemplo: '!tempban @fulano 7d spam',
    data: new SlashCommandBuilder().setName('tempban').setDescription('Bane por tempo limitado').addUserOption(o => o.setName('membro').setDescription('Quem?').setRequired(true)).addIntegerOption(o => o.setName('dias').setDescription('Dias (padrão: 7)').setRequired(false)).addStringOption(o => o.setName('motivo').setDescription('Por quê?').setRequired(false)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!await aguardar(ctx, 'tempban', 3000)) return;

        if (isSlash) await interaction.deferReply({ flags: 64 });

        if (!precisaPermissao(ctx, 'BanMembers') || !precisaBotPermissao(ctx, 'BanMembers')) return;

        let alvo = isSlash ? await resolverMembro(ctx, interaction.options.getUser('membro').id) : await resolverMembro(ctx, args[0]);
        let dias = isSlash ? interaction.options.getInteger('dias') : parseInt(args[1]);
        const motivo = isSlash ? (interaction.options.getString('motivo') || 'Não informado') : (args.slice(2).join(' ') || 'Não informado');

        const limits = config.forGuild((interaction || message).guildId).tempban;
        if (dias == null || Number.isNaN(dias)) dias = limits.defaultDays;
        if (!Number.isSafeInteger(dias) || dias < 1 || dias > limits.maxDays) {
            const embed = erro(`Máximo de dias é ${limits.maxDays}.`);
            return safeReply(ctx, { embeds: [embed] });
        }

        if (!podePunir(ctx, alvo)) return;

        if (!(await confirmar(ctx, `Tempban **${alvo.user.tag}** por **${dias} dias**?\n**Motivo:** ${motivo}`))) return;

        const action = await revalidarAcao(ctx, 'BanMembers', alvo.id);
        if (!action?.target) return;
        alvo = action.target;

        const moderator = isSlash ? interaction.user : message.author;
        const unbanAt = Date.now() + dias * 86400000;
        const id = randomUUID();
        const banReason = `SionixBot tempban ${id}: ${motivo.slice(0, 350)}`;
        if (!db.enqueueJob(id, alvo.guild.id, 'tempban', { userId: alvo.id, banReason }, unbanAt)) {
            return safeReply(ctx, { embeds: [erro('O limite de agendamentos foi atingido.')] });
        }
        try {
            await alvo.ban({ reason: banReason });
        } catch (err) {
            // O ban não aconteceu: cancelar a revisão agendada para não deixar
            // uma entrada zumbi na fila.
            db.cancelJob(alvo.guild.id, id);
            return safeReply(ctx, { embeds: [erro(`Erro no tempban: \`${err.message}\``)] });
        }
        await alvo.send({ embeds: [erro(`Seu acesso foi suspenso. A moderação poderá revisar o banimento em ${dias} dia(s).`)] }).catch(() => {});
        const audit = await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
            targetId: alvo.id, action: 'tempban', reason: motivo, moderatorUser: moderator, targetUser: alvo.user, extra: `${dias} dias` });
        const note = auditNote(audit);
        await safeReply(ctx, { embeds: [sucesso(`**${alvo.user.tag}** foi banido. Revisão manual prevista em **${dias} dias**.\n**Motivo:** ${motivo}${note}`)] });
    },
};
