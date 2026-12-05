const log = require('../core/logger');

module.exports = {
    name: 'clientReady',
    once: true,
    async execute(client) {
        log.boot(`Pronto como ${client.user.tag} em ${client.guilds.cache.size} servidor(es).`);
    },
};
