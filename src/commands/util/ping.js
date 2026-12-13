const { SlashCommandBuilder } = require('discord.js');
const { base } = require('../../core/embed');
const { aguardar } = require('../../core/cooldown');
const { evaluateGatewayHealth } = require('../../core/gateway-health');

module.exports = {
    categoria: 'Util',
    exemplo: '!ping ou /ping',
    data: new SlashCommandBuilder().setName('ping').setDescription('Mostra a latência do bot'),
    async execute({ client, interaction, message, isSlash }) {
        if (!await aguardar({ interaction, message }, 'ping', 2000)) return;
        const start = Date.now();
        // Ping por shard (#11626): indisponível é exibido como tal, nunca -1ms.
        const wsPing = evaluateGatewayHealth(client).pingMs;
        const ws = wsPing !== null ? `${wsPing}ms` : 'indisponível';

        if (isSlash) {
            await interaction.deferReply();
            const rt = Date.now() - start;
            return interaction.editReply({ embeds: [base({ titulo: 'Pong! 🏓', campos: [
                        { name: '📡 WebSocket', value: ws, inline: true },
                        { name: '⏱️ Roundtrip', value: `${rt}ms`, inline: true }
                    ]})]});
        }

        const embed = base({ titulo: 'Pong! 🏓', campos: [
                { name: '📡 WebSocket', value: ws, inline: true },
                { name: '⏱️ Roundtrip', value: 'calculando...', inline: true }
            ]});
        const msg = await message.reply({ embeds: [embed] });
        embed.spliceFields(1, 1, { name: '⏱️ Roundtrip', value: `${Date.now() - start}ms`, inline: true });
        await msg.edit({ embeds: [embed] });
    }
};