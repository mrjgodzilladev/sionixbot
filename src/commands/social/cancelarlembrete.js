const { SlashCommandBuilder } = require('discord.js');
const db = require('../../core/database');

module.exports = {
    categoria: 'Social',
    exemplo: '/cancelarlembrete',
    data: new SlashCommandBuilder().setName('cancelarlembrete').setDescription('Cancela um lembrete seu')
        .addStringOption(option => option.setName('id').setDescription('ID retornado no agendamento').setMaxLength(48).setRequired(true)),
    async execute({ interaction }) {
        if (!interaction?.guildId) return;
        const id = interaction.options.getString('id');
        const cancelled = db.cancelReminder(interaction.guildId, interaction.user.id, id).changes === 1;
        return interaction.reply({
            content: cancelled ? 'Lembrete cancelado.' : 'Esse lembrete não está pendente para você neste servidor.',
            flags: 64,
        });
    },
};
