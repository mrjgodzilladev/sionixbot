const { ActionRowBuilder, ButtonBuilder, ButtonStyle, SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { base, erro } = require('../../core/embed');
const { revalidarAcao } = require('../../core/permissions');
const db = require('../../core/database');
const { createHash, randomUUID } = require('node:crypto');

function tempoParaMs(t) {
    const m = t.match(/^(\d+)(s|m|h|d)$/i); if (!m) return null;
    return parseInt(m[1]) * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2].toLowerCase()];
}

async function encerrarSorteio(client, gw) {
    const canal = await client.channels.fetch(gw.channel_id);
    if (!canal?.isTextBased() || canal.guildId !== gw.guild_id) return 'stale';
    const msg = await canal.messages.fetch(gw.message_id);
    if (msg.author.id !== client.user.id) return 'stale';
    const ranked = db.getEntries(gw.id).map(entry => ({
        id: entry.user_id,
        score: createHash('sha256').update(`${gw.message_id}:${entry.user_id}:${gw.draw_seed || gw.created_at || gw.ends_at}`).digest('hex'),
    }));
    ranked.sort((a, b) => a.score.localeCompare(b.score));
    const winners = ranked.slice(0, gw.winners).map(entry => `<@${entry.id}>`);
    await msg.edit({
        embeds: [base({ titulo: `Sorteio: ${gw.prize}`, descricao: winners.length ? `Vencedores: ${winners.join(', ')}` : 'Ninguém participou.' })],
        components: [], allowedMentions: { parse: [] },
    });
    db.endGiveaway(gw.id);
}

module.exports = {
    encerrarSorteio,
    comandoCriar: {
        categoria: 'Diversão', exemplo: '/giveaway criar',
        data: new SlashCommandBuilder().setName('giveaway').setDescription('Sistema de sorteio').setDefaultMemberPermissions(PermissionFlagsBits.ManageEvents)
            .addSubcommand(sub => sub.setName('criar').setDescription('Cria um novo sorteio').addStringOption(o => o.setName('premio').setDescription('Prêmio').setMaxLength(200).setRequired(true)).addStringOption(o => o.setName('tempo').setDescription('Ex: 1h, 30m, 7d').setRequired(true)).addIntegerOption(o => o.setName('vencedores').setDescription('Ganhadores').setRequired(true).setMinValue(1).setMaxValue(50))),
        async execute({ interaction }) {
            if (!interaction?.guildId) return;
            await interaction.deferReply({ flags: 64 });
            if (!await revalidarAcao({ interaction }, 'ManageEvents', undefined, 'EmbedLinks')) return;

            const premio = interaction.options.getString('premio');
            const tempoStr = interaction.options.getString('tempo');
            const vencedores = interaction.options.getInteger('vencedores');
            const ms = tempoParaMs(tempoStr);
            if (!ms || ms > 30 * 86400000) return interaction.editReply({ embeds: [erro('Tempo inválido. Use 1s, 30m, 1h ou 7d.')] });

            const finalizaEm = Date.now() + ms;
            const embed = base({ titulo: `Sorteio: ${premio}`, descricao: `Clique abaixo para participar!\n\n**Prêmio:** ${premio}\n**Vencedores:** ${vencedores}\n**Termina em:** <t:${Math.floor(finalizaEm / 1000)}:R>`, tipo: 'ok' });
            const botao = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId('giveaway:participar').setLabel('Participar').setEmoji('🎉').setStyle(ButtonStyle.Primary));

            const msg = await interaction.channel.send({ embeds: [embed], components: [botao] });
            const id = randomUUID();
            if (!db.scheduleGiveaway({
                id, guildId: interaction.guildId, channelId: interaction.channelId, messageId: msg.id,
                prize: premio, winners: vencedores, endsAt: finalizaEm, hostId: interaction.user.id,
            })) {
                await msg.delete().catch(() => {});
                return interaction.editReply({ content: 'O limite de agendamentos foi atingido.' });
            }
            await interaction.editReply({ content: '✅ Sorteio criado!' });
        },
    },
};