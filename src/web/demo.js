const { createStore } = require('../core/store');
const { createStudio } = require('./server');
const { listen, studioAddress } = require('./start');
const { validateSettings } = require('../core/guild-settings');

async function main() {
    require('../core/runtime-policy').assertSupportedRuntime();
    const { port, origin } = studioAddress({ STUDIO_PORT: process.env.STUDIO_PORT }, true);
    const store = createStore(':memory:');
    const id = '100000000000000001';
    const user = { id: '100000000000000002' };
    const guild = {
        id, name: 'Farol da Enseada',
        channels: [{ id: '100000000000000003', name: 'boas-vindas' }],
        categories: [{ id: '100000000000000004', name: 'Atendimento' }],
        roles: [{ id: '100000000000000005', name: 'Equipe de suporte' }],
        permissions: { moderation: true, tickets: true, roles: true },
    };
    function reset() {
        store.raw.exec(`BEGIN IMMEDIATE;
            DELETE FROM tickets; DELETE FROM stats_mod; DELETE FROM jobs;
            DELETE FROM polls; DELETE FROM suggestions; DELETE FROM giveaways; COMMIT;`);
        store.putSettings(id, validateSettings({}));
        store.createTicket(id, '100000000000000010', user.id, 'Suporte');
        store.createTicket(id, '100000000000000011', '100000000000000013', 'Parceria');
        store.registrarAcao(id, user.id, '100000000000000099', 'warn', 'Revisão simulada das regras do fórum');
        store.enqueueJob('demo-reminder', id, 'reminder', {}, Date.now() + 3600_000);
        store.createSuggestion(id, guild.channels[0].id, '100000000000000012', user.id, 'Clube de leitura', false);
    }
    reset();
    const access = {
        ready: () => true, guilds: () => [guild],
        authorize: (guildId, userId) => guildId === id && userId === user.id ? guild : null,
        closeTicket(guildId, ticketId, userId) {
            const ticket = store.getTicketById(guildId, ticketId);
            return guildId === id && userId === user.id && ticket
                && store.closeTicket(id, ticket.channel_id, user.id, 'Simulação').changes === 1;
        },
    };
    const stop = await listen(createStudio({ origin, store, access, demo: { user, reset } }), port);
    console.log(`SionixBot Studio, demonstração em ${origin}`);
    async function shutdown() {
        await stop();
        store.raw.close();
    }
    process.once('SIGINT', () => { void shutdown(); });
    process.once('SIGTERM', () => { void shutdown(); });
}

main().catch((error) => {
    // Recusa de política de runtime exibe a causa (como no register);
    // demais falhas seguem com a mensagem genérica da demo.
    if (String(error?.message || '').includes('não é suportado')) console.error(error.message);
    else console.error('Falha ao iniciar a demonstração. Confira a porta configurada.');
    process.exitCode = 1;
});
