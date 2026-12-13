const { SlashCommandBuilder, version } = require('discord.js');
const { base } = require('../../core/embed');
const { aguardar } = require('../../core/cooldown');
const { evaluateGatewayHealth } = require('../../core/gateway-health');

module.exports = {
    categoria: 'Util',
    exemplo: '!botinfo',
    data: new SlashCommandBuilder().setName('botinfo').setDescription('Informações do bot'),
    async execute({ client, interaction, message, isSlash }) {
        if (!await aguardar({ interaction, message }, 'botinfo', 3000)) return;
        const embed = base({ titulo: 'Sobre mim', thumbnail: client.user.displayAvatarURL({ size: 256 }), campos: [
                { name: '🤖 Nome', value: client.user.tag, inline: true },
                { name: '📦 Versão', value: require('../../../package.json').version, inline: true },
                { name: '🏠 Servidores', value: `${client.guilds.cache.size}`, inline: true },
                { name: '💾 Memória', value: `${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(1)} MB`, inline: true },
                { name: '📡 WebSocket', value: (() => { const p = evaluateGatewayHealth(client).pingMs; return p !== null ? `${p}ms` : 'indisponível'; })(), inline: true },
                { name: '📚 discord.js', value: `v${version}`, inline: true }
            ]});
        return isSlash ? interaction.reply({ embeds: [embed] }) : message.reply({ embeds: [embed] });
    }
};