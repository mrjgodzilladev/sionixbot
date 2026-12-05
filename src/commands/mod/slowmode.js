const { revalidarAcao } = require('../../core/permissions');
const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { check } = require('../../core/cooldown');
const log = require('../../core/logger');

module.exports = {
    categoria: 'Moderação',
    exemplo: '!slowmode 10',
    data: new SlashCommandBuilder().setName('slowmode').setDescription('Define o modo lento do canal').addIntegerOption(o => o.setName('segundos').setDescription('0 para desativar').setRequired(true).setMinValue(0).setMaxValue(21600)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!check(isSlash ? interaction.user.id : message.author.id, 'slowmode', 3000)) return;
        if (isSlash) await interaction.deferReply({ flags: 64 });
        const action = await revalidarAcao(ctx, 'ManageChannels');
        if (!action) return;

        const seg = isSlash ? interaction.options.getInteger('segundos') : parseInt(args[0]);
        if (!Number.isSafeInteger(seg) || seg < 0 || seg > 21600) {
            const embed = erro('Manda um número válido.');
            return safeReply(ctx, { embeds: [embed] });
        }

        try {
            const canal = action.channel;
            await canal.setRateLimitPerUser(seg);

            const embed = sucesso(seg === 0 ? 'Slowmode desativado.' : `Slowmode definido para **${seg} segundos**.`);
            await safeReply(ctx, { embeds: [embed] });
        } catch (err) {
            const embed = erro(`Erro: \`${err.message}\``);
            safeReply(ctx, { embeds: [embed] });
        }
    },
};