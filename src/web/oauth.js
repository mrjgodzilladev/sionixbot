const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');

const random = () => randomBytes(32).toString('base64url');

function sameSecret(a, b) {
    return typeof a === 'string' && typeof b === 'string' && a.length === 43 && b.length === 43
        && /^[A-Za-z0-9_-]{43}$/.test(a) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

function discordOAuth({ clientId, secret, redirectUri, request = fetch }) {
    const api = 'https://discord.com/api/v10';
    async function json(path, options) {
        const response = await request(api + path, { ...options, redirect: 'error', signal: AbortSignal.timeout(8_000) });
        if (!response.ok) throw new Error('OAuth indisponível.');
        return response.json();
    }
    return {
        begin() {
            const state = random();
            const verifier = random();
            const params = new URLSearchParams({
                client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: 'identify', state,
                code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url'),
            });
            return { state, verifier, url: 'https://discord.com/oauth2/authorize?' + params };
        },
        async identify(code, verifier) {
            const token = await json('/oauth2/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    client_id: clientId, client_secret: secret, redirect_uri: redirectUri,
                    grant_type: 'authorization_code', code, code_verifier: verifier,
                }),
            });
            const auth = await json('/oauth2/@me', { headers: { Authorization: 'Bearer ' + token.access_token } });
            if (auth.application?.id !== clientId || !auth.scopes?.includes('identify')
                || !/^\d{17,20}$/.test(auth.user?.id ?? '')) throw new Error('Identidade OAuth inválida.');
            return { id: auth.user.id };
        },
    };
}

module.exports = { discordOAuth, random, sameSecret };
