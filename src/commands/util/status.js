const { SlashCommandBuilder, GatewayIntentBits, PermissionFlagsBits } = require('discord.js');
const { base } = require('../../core/embed');
const { aguardar } = require('../../core/cooldown');
const config = require('../../core/config');
const db = require('../../core/database');
const { evaluateGatewayHealth } = require('../../core/gateway-health');

function formatarTempo(ms) {
    const s = Math.floor((ms || 0) / 1000);
    return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

function formatarBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

module.exports = {
    categoria: 'Util', exemplo: '/status',
    data: new SlashCommandBuilder().setName('status').setDescription('Diagnóstico operacional do bot'),
    async execute({ client, interaction, message, isSlash }) {
        if (!isSlash) {
            return message.reply('Para ver o diagnóstico completo, use `/status` (comando de barra). Ele é privado — só você vê a resposta.');
        }
        if (!await aguardar({ interaction }, 'status', 5000)) return;
        const guildId = interaction.guildId;
        const settings = config.forGuild(guildId);
        const admin = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
        // Operador da instalação (STUDIO_OPERATOR_ID) é distinto de admin de
        // guild: só ele vê contagens globais (V4-F3-01).
        const operator = !!process.env.STUDIO_OPERATOR_ID && interaction.user.id === process.env.STUDIO_OPERATOR_ID;
        const memoria = process.memoryUsage();
        // Saúde por shard (#11626): isReady()/ws.status agregados podem
        // permanecer "pronto" após desconexão; quem manda é cada shard.
        const gateway = evaluateGatewayHealth(client);
        const ping = gateway.pingMs;

        let banco = 'indisponível';
        let pendencias = [];
        let diagnostico = [];
        try {
            const capacity = db.getCapacity();
            banco = formatarBytes(capacity.bytes);
            // Pendências visíveis a todos são ESCOPADAS por guild; contagens
            // globais da instalação ficam só no painel de administradores.
            const scopedFailed = db.raw.prepare("SELECT count(*) AS c FROM jobs WHERE guild_id=? AND status='failed'").get(guildId).c;
            const scopedReviews = db.raw.prepare("SELECT count(*) AS c FROM jobs WHERE guild_id=? AND outcome='review_required'").get(guildId).c;
            if (scopedFailed > 0) pendencias.push(`${scopedFailed} tarefa(s) falhada(s) neste servidor`);
            if (scopedReviews > 0) pendencias.push(`${scopedReviews} revisão(ões) manual(is) registrada(s) neste servidor`);
            const jobs = db.raw.prepare("SELECT status, count(*) AS c FROM jobs GROUP BY status").all();
            const jobMap = Object.fromEntries(jobs.map(j => [j.status, j.c]));
            const reviews = db.raw.prepare("SELECT count(*) AS c FROM jobs WHERE outcome='review_required'").get().c;
            const integrity = db.getIntegrityReport();
            if (operator && integrity.totalOrphans > 0) pendencias.push(`${integrity.totalOrphans} registro(s) órfão(s) no banco`);
            if (admin) {
                const intents = client.options?.intents;
                const hasIntent = (bit) => { try { return !!intents?.has(bit); } catch { return false; } };
                const missing = [];
                if (!hasIntent(GatewayIntentBits.GuildMessages)) missing.push('mensagens da guild');
                if (!hasIntent(GatewayIntentBits.MessageContent)) missing.push('conteúdo de mensagens (prefixo/ AutoMod)');
                if (!hasIntent(GatewayIntentBits.GuildMembers)) missing.push('membros (boas-vindas)');
                let orphanTickets = null;
                try {
                    const channelIds = new Set(interaction.guild.channels.cache.keys());
                    orphanTickets = db.listOpenTickets(guildId).filter(t => !channelIds.has(t.channel_id)).length;
                } catch { orphanTickets = null; }
                const guildJobs = Object.fromEntries(
                    db.raw.prepare("SELECT status, count(*) AS c FROM jobs WHERE guild_id=? GROUP BY status").all(guildId).map(j => [j.status, j.c]),
                );
                diagnostico = [
                    { name: 'Módulos', value: `Atendimento: ${settings.modules?.tickets === false ? 'desativado' : 'ativo'} · Sorteios: ${settings.modules?.giveaway === false ? 'desativado' : 'ativo'} · Moderação de mensagens: ${settings.modules?.automod === false ? 'desativado' : 'ativo'}`, inline: false },
                    { name: 'Intents ausentes', value: missing.length ? missing.join(', ') : 'nenhuma essencial ausente', inline: false },
                    { name: 'Agendador deste servidor', value: `${guildJobs.pending || 0} pendente(s) · ${guildJobs.running || 0} em execução · ${guildJobs.failed || 0} falhada(s)`, inline: true },
                    { name: 'Revisões manuais registradas (servidor)', value: `${scopedReviews}`, inline: true },
                    ...(orphanTickets !== null ? [{ name: 'Tickets sem canal (cache local)', value: `${orphanTickets}`, inline: true }] : []),
                    ...(operator ? [
                        { name: 'Agendador (global)', value: `${jobMap.pending || 0} pendente(s) · ${jobMap.running || 0} em execução · ${jobMap.failed || 0} falhada(s)`, inline: true },
                        { name: 'Revisões manuais registradas (global)', value: `${reviews}`, inline: true },
                        { name: 'Integridade do banco (global)', value: integrity.totalOrphans ? `${integrity.totalOrphans} órfão(s) relacional(is)` : 'sem órfãos detectados', inline: true },
                    ] : []),
                ];
            }
        } catch {
            banco = 'indisponível no momento';
            pendencias.push('diagnóstico do banco indisponível');
        }

        const pronto = gateway.operational;
        const rotuloConexao = pronto
            ? `conectado${ping !== null ? ` · ${ping} ms` : ''}`
            : gateway.level === 'syncing'
                ? `conectado (sincronizando guilds)${ping !== null ? ` · ${ping} ms` : ''}`
                : gateway.level === 'connecting' || gateway.level === 'resuming'
                    ? 'reconectando'
                    : gateway.level === 'destroyed'
                        ? 'encerrado'
                        : gateway.level === 'disconnected'
                            ? 'desconectado'
                            : 'inicializando';
        const saude = !pronto
            ? rotuloConexao
            : pendencias.length
                ? `operacional com pendências: ${pendencias.join('; ')}`
                : 'operacional';

        const embed = base({
            titulo: 'Status do SionixBot',
            descricao: `**Saúde:** ${saude}\nNo ar há **${formatarTempo(client.uptime)}**.`,
            tipo: pendencias.length || !pronto ? 'aviso' : 'info',
            campos: [
                { name: 'Conexão', value: rotuloConexao, inline: true },
                { name: 'Memória (heap/RSS)', value: `${(memoria.heapUsed / 1048576).toFixed(1)} / ${(memoria.rss / 1048576).toFixed(1)} MB`, inline: true },
                { name: 'Banco local', value: banco, inline: true },
                ...diagnostico,
            ],
            rodape: `SionixBot 🌀 • Node ${process.version}`,
        });

        return interaction.reply({ embeds: [embed], flags: 64 });
    },
};
