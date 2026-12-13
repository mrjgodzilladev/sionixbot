const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { base, safeReply } = require('../../core/embed');
const { revalidarAcao } = require('../../core/permissions');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação',
    exemplo: '/warns',
    data: new SlashCommandBuilder().setName('warns').setDescription('Consulta avisos de um membro')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption(option => option.setName('membro').setDescription('Usuário consultado').setRequired(true)),
    async execute({ interaction, message, isSlash }) {
        if (!isSlash) return message.reply('Use `/warns` (comando de barra) — ele mostra avisos só para quem tem permissão.');
        if (!interaction?.guildId) return;
        await interaction.deferReply({ flags: 64 });
        const ctx = { interaction };
        if (!await revalidarAcao(ctx, 'ModerateMembers', undefined, null)) return;
        const user = interaction.options.getUser('membro');
        const warnings = db.getWarns(interaction.guildId, user.id);
        return safeReply(ctx, { embeds: [base({
            titulo: `Avisos de ${user.username}`,
            descricao: warnings.map(w => `**#${w.id}** • <t:${Math.floor(w.created_at / 1000)}:d> • ${String(w.reason || 'Sem motivo').slice(0, 180)}`).join('\n')
                || 'Não há avisos registrados.',
        })] });
    },
};
