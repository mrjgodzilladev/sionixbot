const { base } = require('../core/embed');
const config = require('../core/config');
const { isStopping, trackOperation } = require('../core/lifecycle');

async function executar(member) {
        if (isStopping()) return;
        const cfg = config.forGuild(member.guild.id);
        if (!cfg.goodbye?.enabled || !cfg.goodbye.channelId) return;

        const canal = member.guild.channels.cache.get(cfg.goodbye.channelId);
        if (!canal) return;

        const msg = cfg.goodbye.message.replace('{username}', member.user.username).replace('{server}', member.guild.name);
        await canal.send({ embeds: [base({ titulo: 'Até logo...', descricao: msg, tipo: 'aviso', thumbnail: member.user.displayAvatarURL() })] }).catch(() => {});
}

module.exports = {
    name: 'guildMemberRemove',
    execute: (member) => trackOperation(executar(member)),
};