const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { revalidarAcao, precisaPermissao, precisaBotPermissao, podePunir, resolverMembro } = require('../../core/permissions');
const { confirmar } = require('../../core/confirm');
const { finalizeModeration, auditNote } = require('../../core/moderation-audit');
const { aguardar } = require('../../core/cooldown');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação', exemplo: '!ban @fulano spam',
    data: new SlashCommandBuilder().setName('ban').setDescription('Bane um membro').addUserOption(o => o.setName('membro').setDescription('Quem?').setRequired(true)).addStringOption(o => o.setName('motivo').setDescription('Por quê?').setRequired(false)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!await aguardar(ctx, 'ban', 3000)) return;

        if (isSlash) await interaction.deferReply({ flags: 64 });

        if (!precisaPermissao(ctx, 'BanMembers') || !precisaBotPermissao(ctx, 'BanMembers')) return;

        let alvo = isSlash ? await resolverMembro(ctx, interaction.options.getUser('membro').id) : await resolverMembro(ctx, args[0]);
        const motivo = isSlash ? (interaction.options.getString('motivo') || 'Não informado') : (args.slice(1).join(' ') || 'Não informado');
        if (!podePunir(ctx, alvo)) return;

        if (!(await confirmar(ctx, `Tem certeza que quer banir **${alvo.user.tag}**?\n**Motivo:** ${motivo}`))) return;

        const action = await revalidarAcao(ctx, 'BanMembers', alvo.id);
        if (!action?.target) return;
        alvo = action.target;

        const moderator = isSlash ? interaction.user : message.author;
        let banError = null;
        try {
            await alvo.ban({ reason: `${motivo} | Por: ${moderator.tag}` });
        } catch (err) {
            banError = err;
        }
        if (banError) {
            // Resultado externo desconhecido (rede/5xx/timeout): o ban pode ter
            // aterrissado mesmo com o erro local. Conferir o estado real antes
            // de afirmar qualquer coisa ao moderador.
            const networkCodes = ['ECONNRESET', 'ETIMEDOUT', 'ECONNREFUSED', 'EAI_AGAIN', 'ENOTFOUND', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT'];
            const unknownResult = (banError.status >= 500)
                || networkCodes.includes(banError.code) || networkCodes.includes(banError.cause?.code)
                || ['AbortError', 'TimeoutError'].includes(banError.name) || ['AbortError', 'TimeoutError'].includes(banError.cause?.name);
            let landed = false;
            if (unknownResult) {
                const current = await alvo.guild.bans.fetch({ user: alvo.id, force: true }).catch(() => null);
                landed = !!current;
            }
            if (!landed) {
                if (unknownResult) {
                    await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
                        targetId: alvo.id, action: 'ban-unconfirmed', reason: motivo, moderatorUser: moderator, targetUser: alvo.user, extra: 'Resultado externo desconhecido; verificar no Discord' });
                    return safeReply(ctx, { embeds: [erro('Não consegui confirmar se o banimento foi aplicado (falha de rede ou do servidor do Discord). Verifique a lista de banidos antes de repetir a ação.')] });
                }
                const embed = erro(`Não consegui banir essa pessoa. O Discord deve estar me bloqueando. Detalhe: \`${banError.message}\``);
                return safeReply(ctx, { embeds: [embed] });
            }
        }
        // A ação no Discord já aconteceu: falha da auditoria nunca vira
        // "não consegui banir" para o moderador.
        await alvo.send({ embeds: [erro(`Você foi **banido** de **${alvo.guild.name}**.\n**Motivo:** ${motivo}`)] }).catch(() => {});
        const audit = await finalizeModeration({ store: db, client, guildId: alvo.guild.id, moderatorId: moderator.id,
            targetId: alvo.id, action: 'ban', reason: motivo, moderatorUser: moderator, targetUser: alvo.user });
        const note = auditNote(audit);
        await safeReply(ctx, { embeds: [sucesso(`**${alvo.user.tag}** foi banido com sucesso.\n**Motivo:** ${motivo}${note}`)] });
    },
};