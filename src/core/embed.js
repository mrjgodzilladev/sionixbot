const { EmbedBuilder } = require('discord.js');
const config = require('./config');

const CORES = { ok: '#5EEAD4', erro: '#ED4245', aviso: '#FEE75C', info: config.embedColor };

function base({ titulo, descricao, tipo = 'info', autor, campos, imagem, thumbnail, rodape, comData = true } = {}) {
    const footer = (rodape || 'SionixBot 🌀').slice(0, 512);
    const title = titulo ? `${config.emoji} ${titulo}`.slice(0, 256) : '';
    const description = descricao ? String(descricao).slice(0, 3500) : '';
    const author = autor?.name ? { ...autor, name: autor.name.slice(0, 256) } : null;
    const e = new EmbedBuilder().setColor(CORES[tipo] || CORES.info).setFooter({ text: footer });
    if (title) e.setTitle(title);
    if (description) e.setDescription(description);
    if (author) e.setAuthor(author);
    let remaining = 6000 - footer.length - title.length - description.length - (author?.name.length ?? 0);
    for (const field of (campos || []).slice(0, 25)) {
        const name = (String(field.name || '').trim() || '—').slice(0, Math.min(remaining - 1, 256));
        if (remaining <= 1) break;
        const value = (String(field.value || '').trim() || '—').slice(0, Math.min(remaining - name.length, 1024));
        e.addFields({ name, value, inline: field.inline });
        remaining -= name.length + value.length;
    }
    if (imagem) e.setImage(imagem);
    if (thumbnail) e.setThumbnail(thumbnail);
    if (comData) e.setTimestamp();
    return e;
}

async function safeReply(ctx, payload) {
    payload = { ...payload, allowedMentions: { parse: [], repliedUser: false } };
    if (ctx.interaction) {
        if (ctx.interaction.deferred || ctx.interaction.replied) {
            return ctx.interaction.editReply(payload).catch(() => {});
        }
        return ctx.interaction.reply({ ...payload, flags: 64 }).catch(() => {});
    }
    return ctx.message.reply(payload).catch(() => {});
}

module.exports = {
    base,
    // Títulos e tons mais amigáveis
    sucesso: (m, x={}) => base({ titulo: 'Boa! Tudo certo', descricao: m, tipo: 'ok', ...x }),
    erro: (m, x={}) => base({ titulo: 'Opa, deu ruim', descricao: m, tipo: 'erro', ...x }),
    aviso: (m, x={}) => base({ titulo: 'Calma aí', descricao: m, tipo: 'aviso', ...x }),
    info: (m, x={}) => base({ titulo: 'Na real', descricao: m, tipo: 'info', ...x }),
    safeReply
};