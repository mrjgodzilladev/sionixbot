const { REST, Routes } = require('discord.js');
const config = require('./core/config');
const { loadCommands } = require('./core/loader');

async function register() {
    require('./core/runtime-policy').assertSupportedRuntime();
    const args = process.argv.slice(2);
    const [guildFlag, guildId, appFlag, applicationId] = args;
    if (args.length !== 4 || guildFlag !== '--guild' || appFlag !== '--app'
        || !/^\d{17,20}$/.test(guildId) || !/^\d{17,20}$/.test(applicationId)
        || guildId !== config.guildId || applicationId !== process.env.DISCORD_APPLICATION_ID
        || !config.token || config.token === 'cole_seu_token_aqui') {
        throw new Error('Informe --guild e --app com os mesmos IDs autorizados no .env.');
    }
    const client = {};
    loadCommands(client);
    const commands = [...client.commands.values()].map(command => command.data.toJSON());
    if (!commands.length) throw new Error('Nenhum comando carregado.');
    const rest = new REST({ version: '10' }).setToken(config.token);
    const application = await rest.get(Routes.oauth2CurrentApplication());
    if (application.id !== applicationId) throw new Error('O token pertence a outra aplicação.');
    const route = Routes.applicationGuildCommands(applicationId, guildId);
    const existing = await rest.get(route);
    const plan = planRegistration(existing, commands);
    for (const item of plan.patch)
        await rest.patch(Routes.applicationGuildCommand(applicationId, guildId, item.id), { body: item.command });
    for (const command of plan.create)
        await rest.post(route, { body: command });
    // Reconciliação: comandos que a candidata não tem mais são removidos do
    // registro da guild (antes persistiam órfãos para sempre).
    for (const obsolete of plan.remove)
        await rest.delete(Routes.applicationGuildCommand(applicationId, guildId, obsolete.id));
    console.info(`${commands.length} comandos disponíveis no servidor informado.`);
    if (plan.remove.length)
        console.info(`${plan.remove.length} comando(s) obsoleto(s) removido(s) do servidor informado.`);
}

// Planejamento puro (testável sem rede): casa por tipo+nome, como a API.
function planRegistration(existing, desired) {
    const keyOf = (c) => `${c.type ?? 1}:${c.name}`;
    const desiredByKey = new Map(desired.map(c => [keyOf(c), c]));
    const existingByKey = new Map(existing.map(c => [keyOf(c), c]));
    const create = [];
    const patch = [];
    const remove = [];
    for (const [key, command] of desiredByKey) {
        const current = existingByKey.get(key);
        if (current) patch.push({ id: current.id, command });
        else create.push(command);
    }
    for (const [key, current] of existingByKey) {
        if (!desiredByKey.has(key)) remove.push(current);
    }
    return { create, patch, remove };
}

if (require.main === module) register().catch((error) => {
    // Recusa de política de runtime tem causa acionável e deve ser exibida;
    // as demais falhas externas seguem com a mensagem genérica histórica.
    if (String(error?.message || '').includes('não é suportado') || String(error?.message || '').includes('SB-LOCK-001')) console.error(error.message);
    else console.error('Falha no registro. Confira token, aplicação, servidor e acesso do bot.');
    process.exitCode = 1;
});
module.exports = { planRegistration };
