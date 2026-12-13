const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { base, safeReply } = require('../../core/embed');
const { revalidarAcao } = require('../../core/permissions');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação', exemplo: '/historico',
    data: new SlashCommandBuilder().setName('historico').setDescription('Mostra ações recentes de moderação')
        .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
        .addUserOption(option => option.setName('membro').setDescription('Usuário consultado').setRequired(true)),
    async execute({ interaction, message, isSlash }) {
        if (!isSlash) return message.reply('Use `/historico` (comando de barra) — ele mostra dados de moderação só para quem tem permissão.');
        if (!interaction?.guildId) return;
        await interaction.deferReply({ flags: 64 });
        const ctx = { interaction };
        if (!await revalidarAcao(ctx, 'ModerateMembers', undefined, null)) return;
        const user = interaction.options.getUser('membro');
        const actions = db.getHistoricoAlvo(interaction.guildId, user.id);
        return safeReply(ctx, { embeds: [base({
            titulo: `Histórico de ${user.username}`,
            descricao: actions.map(action => `<t:${Math.floor(action.created_at / 1000)}:d> • **${action.acao}** • ${String(action.motivo || 'Sem motivo').slice(0, 180)}`).join('\n')
                || 'Não há ações registradas.',
        })] });
    },
};
