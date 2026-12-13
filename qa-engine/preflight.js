'use strict';

const os = require('node:os');
const path = require('node:path');

// Preflight de segurança do QA Engine.
// Modo padrão: offline/dry-run. Modo real exige TODAS as condições:
//   QA_MODE=real + QA_AUTHORIZED=1 + allowlist de guilds de teste +
//   identidade da aplicação conferível. Sem isso, recusa explicando o porquê.
function evaluatePreflight(env = process.env, opts = {}) {
    const issues = [];
    const mode = env.QA_MODE || 'offline';
    const allowlist = String(env.QA_GUILD_ALLOWLIST || '')
        .split(',').map(s => s.trim()).filter(Boolean);
    const dataDir = env.QA_DATA_DIR || opts.dataDir || '';
    const tmp = os.tmpdir();

    if (mode !== 'offline' && mode !== 'real') issues.push(`QA_MODE inválido: ${mode}`);
    if (env.QA_BOT_ADMINISTRATOR === '1') {
        issues.push('QA_BOT_ADMINISTRATOR=1 é proibido em qualquer modo: nunca conceder Administrator como atalho');
    }
    if (mode === 'real') {
        if (env.QA_AUTHORIZED !== '1') issues.push('modo real sem QA_AUTHORIZED=1 explícito');
        if (!allowlist.length) issues.push('modo real sem QA_GUILD_ALLOWLIST');
        for (const id of allowlist) {
            if (!/^\d{17,20}$/.test(id)) issues.push(`guild id inválido na allowlist: ${id.slice(0, 4)}…`);
        }
        if (!env.DISCORD_APPLICATION_ID) issues.push('modo real sem DISCORD_APPLICATION_ID para conferência de identidade');
        else if (!/^\d{17,20}$/.test(env.DISCORD_APPLICATION_ID)) issues.push('DISCORD_APPLICATION_ID fora do formato snowflake (17–20 dígitos)');
    }
    if (mode === 'offline' && env.DISCORD_TOKEN) {
        issues.push('token presente em modo offline: o engine sintético nunca deve recebê-lo (remova do ambiente)');
    }
    if (mode === 'offline' && dataDir) {
        const resolved = path.resolve(dataDir);
        if (!(resolved === tmp || resolved.startsWith(tmp + path.sep))) {
            issues.push('QA_DATA_DIR fora do diretório temporário em modo offline');
        }
    }
    return { ok: issues.length === 0, mode, allowlist, dryRun: mode !== 'real', issues };
}

function assertRealModeAuthorized(env = process.env) {
    const result = evaluatePreflight(env);
    if (result.mode !== 'real' || !result.ok) {
        throw new Error(`Modo real não autorizado: ${result.issues.join('; ') || 'QA_MODE não é real'}`);
    }
    return result;
}

function assertBotIdentity(clientAppId, env = process.env) {
    const expected = env.DISCORD_APPLICATION_ID;
    if (!expected) throw new Error('DISCORD_APPLICATION_ID ausente para conferência de identidade');
    if (typeof clientAppId !== 'string' || clientAppId !== expected) {
        throw new Error('Identidade do bot não corresponde à aplicação de teste autorizada');
    }
    return true;
}

function assertGuildAllowed(guildId, env = process.env) {
    if (typeof guildId !== 'string') throw new Error('guildId deve ser string snowflake');
    const allowlist = String(env.QA_GUILD_ALLOWLIST || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!allowlist.includes(guildId)) {
        throw new Error(`Guild fora da allowlist de teste: ${guildId.slice(0, 4)}…`);
    }
    return true;
}

module.exports = { evaluatePreflight, assertRealModeAuthorized, assertBotIdentity, assertGuildAllowed };
