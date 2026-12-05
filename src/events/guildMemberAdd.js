const { base } = require('../core/embed');
const config = require('../core/config');
module.exports = {
    name: 'guildMemberAdd',
    async execute(member, client) {
        const guild = member.guild;
        const cfg = config.forGuild(guild.id);

        if (cfg.welcome?.enabled && cfg.welcome.channelId) {
            const canal = guild.channels.cache.get(cfg.welcome.channelId);
            if (canal) {
                const msg = cfg.welcome.message.replace('{user}', member).replace('{username}', member.user.username).replace('{server}', guild.name).replace('{memberCount}', guild.memberCount);
                canal.send({ embeds: [base({ titulo: 'Bem-vindo(a)!', descricao: msg, thumbnail: member.user.displayAvatarURL() })] }).catch(() => {});
            }
            if (cfg.welcome.dm) {
                member.send({ embeds: [base({ titulo: `Bem-vindo ao ${guild.name}!`, descricao: 'Esperamos que você goste daqui. 🌀' })] }).catch(() => {});
            }
        }
    },
};