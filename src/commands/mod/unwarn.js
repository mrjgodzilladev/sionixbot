const { revalidarAcao } = require('../../core/permissions');
const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { finalizeModeration, auditNote } = require('../../core/moderation-audit');
const { aguardar } = require('../../core/cooldown');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação',
    exemplo: '!unwarn 12',
    data: new SlashCommandBuilder().setName('unwarn').setDescription('Remove um aviso pelo ID').addIntegerOption(o => o.setName('id').setDescription('ID do aviso').setRequired(true)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!await aguardar(ctx, 'unwarn', 2000)) return;
        if (isSlash) await interaction.deferReply({ flags: 64 });
        const action = await revalidarAcao(ctx, 'ModerateMembers', undefined, null);
        if (!action) return;

        const id = isSlash ? interaction.options.getInteger('id') : parseInt(args[0]);
        if (!id) {
            const embed = erro('Precisa do ID do aviso.');
            return safeReply(ctx, { embeds: [embed] });
        }

        const guild = isSlash ? interaction.guild : message.guild;
        const res = db.removeWarn(id, guild.id);

        if (res.changes === 0) {
            const embed = erro(`Aviso #${id} não encontrado.`);
            return safeReply(ctx, { embeds: [embed] });
        }

        const moderator = isSlash ? interaction.user : message.author;
        const audit = await finalizeModeration({ store: db, client, guildId: guild.id, moderatorId: moderator.id,
            targetId: String(id), action: 'unwarn', reason: `Removeu aviso #${id}`, moderatorUser: moderator, targetUser: { tag: 'removido' } });
        await safeReply(ctx, { embeds: [sucesso(`Aviso #${id} removido.${auditNote(audit)}`)] });
    },
};