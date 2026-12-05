const { randomUUID } = require('node:crypto');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { base, safeReply } = require('./embed');

module.exports = {
    confirmar: async (ctx, msg, embeds = []) => {
        const id = randomUUID();
        const yes = `${id}:sim`;
        const no = `${id}:nao`;
        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId(yes).setLabel('Sim, pode fazer').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId(no).setLabel('Não, cancela').setStyle(ButtonStyle.Secondary)
        );

        const payload = { embeds: [base({ titulo: 'Só confirmando...', descricao: msg, tipo: 'aviso' }), ...embeds], components: [row], fetchReply: true };

        // CORREÇÃO: O safeReply agora retorna a mensagem enviada, resolvendo o problema no modo prefixo.
        const m = await safeReply(ctx, payload);

        if (!m) return false;

        try {
            const autorId = ctx.interaction?.user.id || ctx.message.author.id;
            const i = await m.awaitMessageComponent({ filter: (i) => i.user.id === autorId && i.guildId === (ctx.interaction || ctx.message).guildId
                && i.channelId === m.channelId && i.message.id === m.id && (i.customId === yes || i.customId === no), time: 30000 });
            const sim = i.customId === yes;
            await i.update({ components: [] }).catch(()=>{});
            return sim;
        } catch {
            await m.edit({ embeds: [base({ descricao: 'Deu tempo, a ação foi cancelada por segurança.', tipo: 'aviso' })], components: [] }).catch(()=>{});
            return false;
        }
    }
};