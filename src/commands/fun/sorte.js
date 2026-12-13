const { SlashCommandBuilder } = require('discord.js'); const { base, erro } = require('../../core/embed'); const { aguardar } = require('../../core/cooldown');
module.exports = {
    categoria: 'Diversão', exemplo: '!sorte',
    data: new SlashCommandBuilder().setName('sorte').setDescription('Sorteia um membro entre os visíveis no servidor'),
    async execute({ interaction, message, isSlash }) {
        if (!await aguardar({ interaction, message }, 'sorte', 3000)) return;
        const guild = isSlash ? interaction.guild : message.guild;
        // Presença nem sempre está em cache (intents/limites): o sorteio usa os
        // membros visíveis localmente e diz isso — sem pool vazio silencioso.
        const membros = guild.members.cache.filter(m => !m.user.bot).map(m => m);
        if (membros.length === 0) {
            const embed = erro('Não encontrei membros visíveis para sortear neste servidor no momento.');
            return isSlash ? interaction.reply({ embeds: [embed], flags: 64 }) : message.reply({ embeds: [embed] });
        }
        const sorteado = membros[Math.floor(Math.random() * membros.length)];
        const embed = base({ titulo: '🎲 Sorteio', descricao: `O escolhido da vez foi... **${sorteado.user.tag}**! 🎉\nSorteio entre os ${membros.length} membro(s) visível(is) localmente (a presença em tempo real pode estar incompleta).`, thumbnail: sorteado.user.displayAvatarURL() });
        return isSlash ? interaction.reply({ embeds: [embed] }) : message.reply({ embeds: [embed] });
    }
};