const { matchesRolePanel } = require('../core/authorization');
const { resolveRoleAction } = require('../core/role-panel');
const log = require('../core/logger');
const { erro, base, safeReply } = require('../core/embed');
const config = require('../core/config');
const db = require('../core/database');
const { isStopping, trackOperation } = require('../core/lifecycle');

async function executar(interaction, client) {
        if (isStopping()) {
            return interaction.reply({ embeds: [erro('O bot está encerrando e não aceita novas operações agora. Tente novamente em instantes.')], flags: 64 }).catch(() => {});
        }
        if (!interaction.guildId) return;

        // 1. Slash Commands
        if (interaction.isChatInputCommand()) {
            const cmd = client.commands.get(interaction.commandName);
            if (!cmd) return;
            try { await cmd.execute({ client, interaction, isSlash: true }); }
            catch (err) {
                log.error(`Falha executando /${interaction.commandName}.`);
                const payload = { embeds: [erro('Erro ao executar. 🔧')], flags: 64 };
                if (interaction.replied || interaction.deferred) await interaction.followUp(payload).catch(() => {});
                else await interaction.reply(payload).catch(() => {});
            }
            return;
        }

        // 2. Menus Suspensos
        if (interaction.isStringSelectMenu()) {
            if (interaction.customId === 'help:selecionar') {
                const cmd = client.commands.get(interaction.values[0]);
                if (!cmd) return;
                return interaction.reply({ embeds: [base({ titulo: `Comando: ${cmd.data.name}`, campos: [{ name: '📝 O que faz', value: cmd.data.description || 'Sem descrição.' }] })], flags: 64 });
            }
            if (interaction.customId === 'ticket:menu') {
                return require('../modules/tickets').abrirTicket(interaction);
            }
            if (interaction.customId === 'setup:menu') {
                if (!interaction.memberPermissions?.has('ManageGuild')) {
                    return interaction.reply({ content: 'Você precisa de Gerenciar Servidor.', flags: 64 });
                }
                const valor = interaction.values[0];
                if (valor === 'logs') return interaction.reply({ content: '👉 Use o comando `/config setlogs canal:#seu-canal` para configurar.', flags: 64 });
                if (valor === 'tickets') return interaction.reply({ content: '👉 Use o comando `/config setticket cargo_suporte:@cargo` para configurar.', flags: 64 });
                if (valor === 'welcome') return interaction.reply({ content: '👉 Use /config setwelcome para escolher o canal.', flags: 64 });
                if (valor === 'sugestoes') return interaction.reply({ content: '👉 Use /config setsugestoes para escolher o canal.', flags: 64 });
                if (valor === 'giveaway') return interaction.reply({ content: '👉 Use o comando `/giveaway criar` para começar!', flags: 64 });
            }
            return;
        }

        // 3. Botões
        if (interaction.isButton()) {
            const id = interaction.customId;
            try {
                // Embeds e Tickets
                if (id === 'ticket:fechar') return await require('../modules/tickets').fecharTicket(interaction);

                // Giveaway
                if (id === 'giveaway:participar') {
                    if (config.forGuild(interaction.guildId).modules?.giveaway === false) {
                        return interaction.reply({ content: 'O módulo de sorteios está desativado neste servidor.', flags: 64 });
                    }
                    const gw = db.getGiveawayByMessage(interaction.guildId, interaction.channelId, interaction.message.id);
                    if (!gw || gw.ended || gw.ends_at <= Date.now()) return interaction.reply({ content: 'Sorteio encerrado.', flags: 64 });
                    if (db.hasEntry(gw.id, interaction.user.id)) return interaction.reply({ content: '⚠️ Você já está participando!', flags: 64 });
                    if (!db.enterGiveaway(gw.id, interaction.user.id).changes) {
                        return interaction.reply({ content: 'Sorteio lotado ou inscrição já registrada.', flags: 64 });
                    }
                    return interaction.reply({ content: '✅ Você entrou no sorteio!', flags: 64 });
                }

                // Cargos
                if (id.startsWith('role:')) {
                    await interaction.deferReply({ flags: 64 });
                    if (interaction.message.author.id !== client.user.id) {
                        return interaction.editReply({ content: 'Este botão de cargo está indisponível.' });
                    }
                    const request = {
                        guild_id: interaction.guildId, channel_id: interaction.channelId,
                        message_id: interaction.message.id, role_id: id.slice(5),
                    };
                    const panel = request.guild_id && db.getRolePanel(request.guild_id, request.message_id);
                    const approval = matchesRolePanel(panel, request) && panel.approval;
                    const action = approval && await resolveRoleAction(interaction, request.role_id);
                    if (!action || action.approval !== approval) {
                        if (approval) db.suspendRolePanel(interaction.guildId, interaction.message.id, approval);
                        return interaction.editReply({ content: 'Este botão de cargo está indisponível.' });
                    }
                    const { actor, role } = action;
                    const removing = actor.roles.cache.has(role.id);
                    if (removing) await actor.roles.remove(role);
                    else await actor.roles.add(role);
                    return interaction.editReply({
                        content: removing ? 'Cargo removido.' : 'Cargo adicionado!',
                        allowedMentions: { parse: [] },
                    });
                }

                // Enquete (NOVA ETAPA 4)
                if (id.startsWith('enquete:')) {
                    const optionIndex = Number(id.slice('enquete:'.length));
                    const poll = db.getPollByMessage(interaction.guildId, interaction.channelId, interaction.message.id);
                    if (!poll || !/^enquete:\d+$/.test(id) || optionIndex >= JSON.parse(poll.options).length) return interaction.reply({ content: 'Enquete não encontrada.', flags: 64 });

                    db.votePoll(poll.id, interaction.user.id, optionIndex);

                    // Atualiza o embed da enquete na mensagem
                    const enqueteModule = require('../commands/social/enquete');
                    const novoEmbed = await enqueteModule.montarEmbedPoll(poll);

                    await interaction.message.edit({ embeds: [novoEmbed] });
                    return interaction.reply({ content: '✅ Seu voto foi registrado!', flags: 64 });
                }

                // Sugestão
                if (id === 'sugestao:up' || id === 'sugestao:down') {
                    const sug = db.getSuggestionByMessage(interaction.guildId, interaction.channelId, interaction.message.id);
                    if (!sug) return interaction.reply({ content: 'Sugestão não encontrada.', flags: 64 });
                    const voto = id.endsWith('up') ? 'up' : 'down';
                    const resultado = db.voteSuggestion(sug.id, interaction.user.id, voto);

                    const updatedSug = db.getSuggestionByMessage(interaction.guildId, interaction.channelId, interaction.message.id);
                    const autorOriginal = updatedSug.anonymous ? 'Anônimo' : `<@${updatedSug.author_id}>`;

                    const embed = base({ titulo: '💡 Nova Sugestão', descricao: updatedSug.content, rodape: `Enviado por: ${autorOriginal}`, campos: [{ name: 'Votos 👍', value: `${updatedSug.upvotes}`, inline: true }, { name: 'Votos 👎', value: `${updatedSug.downvotes}`, inline: true }] });

                    await interaction.message.edit({ embeds: [embed] });
                    return interaction.reply({ content: resultado.removido ? 'Seu voto foi removido.' : '✅ Voto registrado!', flags: 64 });
                }

            } catch (err) {
                log.error('Falha ao processar um botão.');
                await safeReply({ interaction }, { content: '❌ Erro ao processar.' });
            }
        }
}

module.exports = {
    name: 'interactionCreate',
    execute: (interaction, client) => trackOperation(executar(interaction, client)),
};
