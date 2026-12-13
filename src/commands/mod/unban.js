const { revalidarAcao } = require('../../core/permissions');
const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { finalizeModeration, auditNote } = require('../../core/moderation-audit');
const { aguardar } = require('../../core/cooldown');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação',
    exemplo: '!unban 123456789',
    data: new SlashCommandBuilder().setName('unban').setDescription('Desbane um usuário pelo ID').addStringOption(o => o.setName('id').setDescription('ID do usuário').setRequired(true)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!await aguardar(ctx, 'unban', 3000)) return;
        if (isSlash) await interaction.deferReply({ flags: 64 });
        const action = await revalidarAcao(ctx, 'BanMembers');
        if (!action) return;

        const id = isSlash ? interaction.options.getString('id') : args[0];
        if (!/^\d+$/.test(id)) return safeReply(ctx, { content: 'ID inválido.' });

        const moderator = isSlash ? interaction.user : message.author;
        const guild = isSlash ? interaction.guild : message.guild;
        let banido;
        try {
            banido = await guild.bans.fetch({ user: id, force: true }).catch(error => {
                if (error.code === 10026) return null;
                throw error;
            });
        } catch (err) {
            return safeReply(ctx, { embeds: [erro(`Erro ao desbanir: \`${err.message}\``)] });
        }
        if (!banido) {
            return safeReply(ctx, { embeds: [erro('Esse usuário não está banido.')] });
        }
        if (!await revalidarAcao(ctx, 'BanMembers')) return;
        try {
            await guild.members.unban(id, `Desbanido por ${moderator.tag}`);
        } catch (err) {
            return safeReply(ctx, { embeds: [erro(`Erro ao desbanir: \`${err.message}\``)] });
        }
        const audit = await finalizeModeration({ store: db, client, guildId: guild.id, moderatorId: moderator.id,
            targetId: id, action: 'unban', reason: 'Desbanido', moderatorUser: moderator, targetUser: banido.user });
        const note = auditNote(audit);
        await safeReply(ctx, { embeds: [sucesso(`**${banido.user.tag}** foi desbanido.${note}`)] });
    },
};