const { revalidarAcao } = require('../../core/permissions');
const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { check } = require('../../core/cooldown');

module.exports = {
    categoria: 'Moderação',
    exemplo: '!lock',
    data: new SlashCommandBuilder().setName('lock').setDescription('Tranca o canal para o @everyone').addBooleanOption(o => o.setName('desativar').setDescription('Destrancar o canal?').setRequired(false)),
    async execute({ client, interaction, message, isSlash }) {
        const ctx = { client, interaction, message };
        if (!check(isSlash ? interaction.user.id : message.author.id, 'lock', 3000)) return;
        if (isSlash) await interaction.deferReply({ flags: 64 });
        const action = await revalidarAcao(ctx, 'ManageChannels', undefined, 'ManageRoles');
        if (!action) return;

        const destrancar = isSlash ? interaction.options.getBoolean('desativar') : false;
        const canal = action.channel;

        try {
            await canal.permissionOverwrites.edit(canal.guild.id, { SendMessages: destrancar ? null : false });
            const embed = sucesso(destrancar ? 'Canal destrancado! 🔓' : 'Canal trancado! 🔒');
            await safeReply(ctx, { embeds: [embed] });
        } catch (err) {
            const embed = erro(`Erro: \`${err.message}\``);
            safeReply(ctx, { embeds: [embed] });
        }
    },
};