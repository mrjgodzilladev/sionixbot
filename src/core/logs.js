const { base } = require('./embed'); const config = require('./config');
module.exports = {
    enviarLog: async (client, guildId, embed) => {
        const { logs } = config.forGuild(guildId);
        if (!logs?.enabled || !logs?.channelId) return;
        const c = await client.channels.fetch(logs.channelId).catch(()=>null);
        if (c?.isTextBased() && c.guildId === guildId) await c.send({ embeds: [embed] }).catch(()=>{});
    },
    logModeracao: async (client, { guildId, acao, moderador, alvo, motivo, extra }) => {
        const embed = base({ titulo: `Moderação: ${acao}`, tipo: 'aviso', campos: [
                { name: '👮 Moderador', value: `${moderador.tag}`, inline: false },
                { name: '🎯 Alvo', value: `${alvo.tag}`, inline: false },
                { name: '📝 Motivo', value: motivo || 'Não informado', inline: false },
                ...(extra ? [{ name: 'ℹ️ Extra', value: extra, inline: false }] : [])
            ]});
        await module.exports.enviarLog(client, guildId, embed);
    }
};