const { SlashCommandBuilder } = require('discord.js');
const { erro, safeReply } = require('../../core/embed');

module.exports = {
    categoria: 'Moderação', exemplo: '!nuke',
    data: new SlashCommandBuilder().setName('nuke').setDescription('Recriação de canal indisponível'),
    async execute(ctx) {
        return safeReply(ctx, { embeds: [erro('A recriação de canais está desabilitada.')], flags: 64 });
    },
};
