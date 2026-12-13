/**
 * 🌀 EVENTO: messageCreate — ouve comandos por prefixo (!ping)
 */
const config = require('../core/config');
const log = require('../core/logger');
const { erro } = require('../core/embed');
const trust = require('../core/trust');
const automod = require('../core/automod');
const db = require('../core/database');
const { isStopping, trackOperation } = require('../core/lifecycle');
const { logModeracao } = require('../core/logs');

// Falha de remoção não pode ficar só no console: a moderação do servidor
// precisa saber que uma mensagem problemática continua visível.
async function alertarModeracao(client, message, acao, motivo) {
    try {
        await logModeracao(client, {
            guildId: message.guildId, acao, moderador: client.user,
            alvo: message.author, motivo: `${motivo} (falha ao remover automaticamente)`,
        });
    } catch { /* log em canal é best-effort */ }
}

// A remoção precisa ser confirmada antes de qualquer afirmação ao usuário:
// sem permissão da API, a mensagem continua visível e deve ser tratada como
// pendência de moderação, não como sucesso.
async function tentarRemover(message, contexto) {
    try {
        await message.delete();
        return true;
    } catch (error) {
        log.error(`Falha ao remover mensagem (${contexto}):`, error);
        return false;
    }
}

async function executar(message, client) {
        if (isStopping()) return;
        if (message.author.bot || !message.guild) return;

        const settings = config.forGuild(message.guildId);

        // 1. Trust Score (Contas novas)
        if (!trust.verificar(message.member, settings)) {
            if (!await tentarRemover(message, 'trust')) {
                await alertarModeracao(client, message, 'Trust', 'Conta muito nova');
            }
            return message.author.send({ embeds: [erro('Sua conta é muito nova para enviar mensagens aqui.')] }).catch(() => {});
        }

        // 2. AutoMod (Filtros de conteúdo)
        const motivoAutomod = automod.verificar(message, settings);
        if (motivoAutomod) {
            const removida = await tentarRemover(message, 'automod');
            if (!removida) {
                await alertarModeracao(client, message, 'AutoMod', motivoAutomod);
                return message.author.send({ embeds: [erro(`Detectei um problema nesta mensagem (**${motivoAutomod}**), mas não consegui removê-la automaticamente. Avise a moderação do servidor.`)] }).catch(() => {});
            }
            return message.author.send({ embeds: [erro(`Sua mensagem foi removida: **${motivoAutomod}**`)] }).catch(() => {});
        }

        if (db.getAfk(message.guildId, message.author.id)) db.removeAfk(message.guildId, message.author.id);
        const notices = [];
        for (const id of [...message.mentions.users.keys()].slice(0, 3)) {
            if (id === message.author.id) continue;
            const afk = db.getAfk(message.guildId, id);
            if (afk) notices.push(`<@${id}> está ausente. ${afk.reason.slice(0, 180)}`);
        }
        if (notices.length) await message.reply({
            content: notices.join('\n'),
            allowedMentions: { parse: [], repliedUser: false },
        }).catch(() => {});

        // 3. Execução de comandos
        if (!message.content.startsWith(settings.prefix)) return;

        const args = message.content.slice(settings.prefix.length).trim().split(/\s+/);
        const cmdName = args.shift()?.toLowerCase();
        if (!cmdName) return;

        const comando = client.commands.get(cmdName);
        if (!comando) return;

        try {
            await comando.execute({ client, message, args, isSlash: false });
        } catch (err) {
            log.error(`Deu ruim em !${cmdName}:`, err);
            message.reply({ embeds: [erro('Erro ao executar o comando. 🔧')] }).catch(() => {});
        }
}

module.exports = {
    name: 'messageCreate',
    execute: (message, client) => trackOperation(executar(message, client)),
};