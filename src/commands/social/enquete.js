const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { base, erro } = require('../../core/embed');
const { aguardar } = require('../../core/cooldown');
const db = require('../../core/database');

// Função para montar o embed da enquete com a contagem atualizada
async function montarEmbedPoll(poll) {
    const opts = JSON.parse(poll.options);
    const results = db.getPollResults(poll.id);

    const counts = new Array(opts.length).fill(0);
    results.forEach(r => { if (r.option_index >= 0 && r.option_index < opts.length) counts[r.option_index] = r.count; });

    const totalVotos = counts.reduce((a, b) => a + b, 0);
    const descricao = `**${poll.question}**\n\n` + opts.map((opt, i) => {
        const pct = totalVotos === 0 ? 0 : Math.round((counts[i] / totalVotos) * 100);
        const barra = '█'.repeat(Math.round(pct / 10)) + '░'.repeat(10 - Math.round(pct / 10));
        return `**${i + 1}.** ${opt}\n${barra} ${pct}% (${counts[i]} votos)`;
    }).join('\n\n');

    return base({
        titulo: '📊 Enquete',
        descricao,
        rodape: `Total de votos: ${totalVotos} • Clique em um botão para votar`
    });
}

module.exports = {
    categoria: 'Social', exemplo: '/enquete',
    data: new SlashCommandBuilder().setName('enquete').setDescription('Cria uma enquete').addStringOption(o => o.setName('pergunta').setDescription('A pergunta').setMaxLength(200).setRequired(true)).addStringOption(o => o.setName('opcoes').setDescription('Separe as opções por vírgula (máximo 5)').setRequired(true)),
    async execute({ interaction, isSlash }) {
        if (!isSlash || !await aguardar({ interaction }, 'enquete', 5000)) return;
        const pergunta = interaction.options.getString('pergunta');
        const opcoesBrutas = interaction.options.getString('opcoes').split(',').map(o => o.trim());

        if (opcoesBrutas.length > 5) return interaction.reply({ embeds: [erro(`Você enviou ${opcoesBrutas.length} opções, mas o máximo é 5. Nada foi criado — envie no máximo 5, separadas por vírgula.`)], flags: 64 });
        const opcoes = opcoesBrutas;
        if (opcoes.length < 2 || opcoes.some(option => !option || option.length > 120)) return interaction.reply({ embeds: [erro('Use de 2 a 5 opções com até 120 caracteres.')], flags: 64 });

        const embed = base({
            titulo: '📊 Enquete',
            descricao: `**${pergunta}**\n\n` + opcoes.map((op, i) => `**${i + 1}.** ${op}`).join('\n\n'),
            rodape: 'Criada por ' + interaction.user.username
        });

        const botoes = new ActionRowBuilder();
        opcoes.forEach((op, i) => {
            botoes.addComponents(new ButtonBuilder().setCustomId(`enquete:${i}`).setLabel(`${i + 1}`).setStyle(ButtonStyle.Primary));
        });

        const msg = await interaction.reply({ embeds: [embed], components: [botoes], fetchReply: true });
        db.createPoll(interaction.guild.id, interaction.channel.id, msg.id, pergunta, opcoes);
    },

    // AQUI É O SEGREDO: A função precisa estar dentro do module.exports!
    montarEmbedPoll: montarEmbedPoll
};