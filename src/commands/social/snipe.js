const { SlashCommandBuilder } = require('discord.js');
const { safeReply } = require('../../core/embed');

module.exports = {
    categoria: 'Social',
    exemplo: '/snipe',
    data: new SlashCommandBuilder().setName('snipe').setDescription('Recuperação de mensagens indisponível'),
    async execute(ctx) {
        return safeReply(ctx, { content: 'A recuperação de mensagens apagadas está desativada.' });
    },
};
