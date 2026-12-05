const log = require('./core/logger');
const { Client, GatewayIntentBits, Options } = require('discord.js');
const config = require('./core/config');
const { loadCommands, loadEvents } = require('./core/loader');
const { createShutdown } = require('./core/lifecycle');

async function main() {
    if (!config.token || config.token === 'cole_seu_token_aqui') {
        throw new Error('DISCORD_TOKEN deve ser configurado no .env.');
    }
    config.importLegacy();
    const db = require('./core/database');
    const scheduler = require('./core/scheduler');
    const intents = [GatewayIntentBits.Guilds];
    if (process.env.ENABLE_PREFIX === '1') {
        intents.push(GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent);
    }
    if (process.env.ENABLE_GREETINGS === '1') intents.push(GatewayIntentBits.GuildMembers);
    const client = new Client({
        intents,
        allowedMentions: { parse: [], repliedUser: false },
        makeCache: Options.cacheWithLimits({
            ...Options.DefaultMakeCacheSettings,
            MessageManager: 0, PresenceManager: 0, ReactionManager: 0,
            GuildMemberManager: 200, ThreadManager: 0, VoiceStateManager: 0,
        }),
        rest: { timeout: 15_000, retries: 2 },
    });
    let studioStartup;
    const stop = createShutdown({
        destroyClient: async () => {
            try {
                const stopStudio = await studioStartup?.catch(() => undefined);
                await stopStudio?.();
            } finally {
                await client.destroy();
            }
        },
        stopJobs: () => scheduler.parar(),
        closeStore: () => db.raw.close(),
    });
    let stopping = false;
    async function exit(code) {
        if (stopping) {
            if (code) process.exitCode = code;
            return;
        }
        stopping = true;
        process.exitCode = code;
        const deadline = setTimeout(() => process.exit(process.exitCode || 1), 20_000);
        deadline.unref();
        try {
            await stop();
        } catch {
            process.exitCode = 1;
            log.error('Falha no encerramento.');
        } finally {
            clearTimeout(deadline);
        }
    }
    process.once('SIGINT', () => { void exit(0); });
    process.once('SIGTERM', () => { void exit(0); });
    process.on('uncaughtException', () => {
        log.error('Erro fatal no processo.');
        void exit(1);
    });
    process.on('unhandledRejection', () => {
        log.error('Rejeição sem tratamento.');
        void exit(1);
    });
    try {
        loadCommands(client);
        if (!client.commands.size) throw new Error('Nenhum comando foi carregado.');
        loadEvents(client);
        client.once('clientReady', () => { if (!stopping) scheduler.iniciar(client); });
        if (process.env.ENABLE_STUDIO === '1') {
            studioStartup = require('./web/start').startProduction({ client, store: db, env: process.env });
            await studioStartup;
        }
        if (!stopping) await client.login(config.token);
    } catch {
        if (stopping) return;
        log.error('Falha ao iniciar a sessão do bot.');
        await exit(1);
    }
}

main().catch(error => {
    log.error('Falha de inicialização:', error.message);
    process.exitCode = 1;
});
