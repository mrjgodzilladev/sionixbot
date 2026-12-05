const { revalidarAcao } = require('../../core/permissions');
const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { logModeracao } = require('../../core/logs');
const { check } = require('../../core/cooldown');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação',
    exemplo: '!unwarn 12',
    data: new SlashCommandBuilder().setName('unwarn').setDescription('Remove um aviso pelo ID').addIntegerOption(o => o.setName('id').setDescription('ID do aviso').setRequired(true)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!check(isSlash ? interaction.user.id : message.author.id, 'unwarn', 2000)) return;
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

        const embed = sucesso(`Aviso #${id} removido.`);
        await safeReply(ctx, { embeds: [embed] });
        await logModeracao(client, { guildId: (interaction || message).guildId, acao: 'Unwarn', moderador: isSlash ? interaction.user : message.author, alvo: { tag: 'removido', id: '-' }, motivo: `Removeu aviso #${id}` });
    },
};