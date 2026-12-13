const log = require('./core/logger');
const { Client, GatewayIntentBits, Options } = require('discord.js');
const config = require('./core/config');
const { loadCommands, loadEvents } = require('./core/loader');
const { createShutdown } = require('./core/lifecycle');

async function main() {
    require('./core/runtime-policy').assertSupportedRuntime();
    if (!config.token || config.token === 'cole_seu_token_aqui') {
        throw new Error('DISCORD_TOKEN deve ser configurado no .env.');
    }
    config.importLegacy();
    const db = require('./core/database');
    try {
        const { replayed, remaining } = require('./core/moderation-audit').replayOutbox(db);
        if (replayed || remaining) log.info(`Reconciliação de auditoria: ${replayed} registro(s) aplicados, ${remaining} pendente(s).`);
    } catch (error) {
        log.error('Falha na reconciliação inicial de auditoria:', error.message);
    }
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
                // Logout/reconexão pendente não pode segurar o encerramento:
                // destroy limitado (o timer absoluto de exit() é o backstop).
                await Promise.race([
                    Promise.resolve(client.destroy()),
                    new Promise(resolve => { const t = setTimeout(resolve, 5000); t.unref?.(); }),
                ]);
            }
        },
        stopJobs: () => scheduler.parar(),
        closeStore: () => db.raw.close(),
        releaseLock: () => { db.instanceLock?.release(); db.outboxGuard?.release(); },
        drainTimeoutMs: 10_000,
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
        } catch (error) {
            process.exitCode = 1;
            log.error('Falha no encerramento:', error);
        } finally {
            clearTimeout(deadline);
        }
    }
    process.once('SIGINT', () => { void exit(0); });
    process.once('SIGTERM', () => { void exit(0); });
    process.on('uncaughtException', (error) => {
        log.error('Erro fatal no processo:', error);
        void exit(1);
    });
    process.on('unhandledRejection', (error) => {
        log.error('Rejeição sem tratamento:', error);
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
    log.error('Falha de inicialização:', error);
    process.exitCode = 1;
});
