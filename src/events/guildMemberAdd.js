const { base } = require('../core/embed');
const config = require('../core/config');
const { isStopping, trackOperation } = require('../core/lifecycle');

async function executar(member, client) {
        if (isStopping()) return;
        const guild = member.guild;
        const cfg = config.forGuild(guild.id);

        if (cfg.welcome?.enabled && cfg.welcome.channelId) {
            const canal = guild.channels.cache.get(cfg.welcome.channelId);
            if (canal) {
                const msg = cfg.welcome.message.replace('{user}', member).replace('{username}', member.user.username).replace('{server}', guild.name).replace('{memberCount}', guild.memberCount);
                await canal.send({ embeds: [base({ titulo: 'Bem-vindo(a)!', descricao: msg, thumbnail: member.user.displayAvatarURL() })] }).catch(() => {});
            }
            if (cfg.welcome.dm) {
                await member.send({ embeds: [base({ titulo: `Bem-vindo ao ${guild.name}!`, descricao: 'Seja bem-vindo(a)!' })] }).catch(() => {});
            }
        }
}

module.exports = {
    name: 'guildMemberAdd',
    execute: (member, client) => trackOperation(executar(member, client)),
};