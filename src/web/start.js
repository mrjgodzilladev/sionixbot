const { once } = require('node:events');
const { createStudio } = require('./server');

function studioAddress(env, demo = false) {
    const port = Number(env.STUDIO_PORT ?? 3840);
    const origin = env.STUDIO_ORIGIN ?? `http://127.0.0.1:${port}`;
    const url = new URL(origin);
    if (!Number.isInteger(port) || port < 1024 || port > 65535 || url.origin !== origin
        || (url.protocol !== 'https:' && origin !== `http://127.0.0.1:${port}`)
        || (demo && origin !== `http://127.0.0.1:${port}`)) throw new Error('Origem ou porta do Studio inválida.');
    return { port, origin };
}

async function listen(server, port) {
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
    return () => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

async function startProduction({ client, store, env }) {
    const { discordOAuth } = require('./oauth');
    const { discordAccess } = require('./discord-access');
    const { port, origin } = studioAddress(env);
    const clientId = env.STUDIO_CLIENT_ID;
    const secret = env.STUDIO_CLIENT_SECRET;
    if (!/^\d{17,20}$/.test(clientId ?? '') || !secret) throw new Error('Configure as credenciais OAuth do Studio.');
    const access = discordAccess(client, clientId, store);
    const oauth = discordOAuth({ clientId, secret, redirectUri: origin + '/auth/callback' });
    return listen(createStudio({ origin, store, oauth, access, operatorId: env.STUDIO_OPERATOR_ID }), port);
}

module.exports = { listen, startProduction, studioAddress };
