const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, aviso, safeReply } = require('../../core/embed');
const { revalidarAcao, precisaPermissao, precisaBotPermissao } = require('../../core/permissions');
const { confirmar } = require('../../core/confirm');
const { finalizeModeration, auditNote } = require('../../core/moderation-audit');
const { aguardar } = require('../../core/cooldown');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação', exemplo: '!clear 20',
    data: new SlashCommandBuilder().setName('clear').setDescription('Apaga mensagens').addIntegerOption(o => o.setName('quantidade').setDescription('1 a 100').setRequired(true).setMinValue(1).setMaxValue(100)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!await aguardar(ctx, 'clear', 5000)) return;

        if (isSlash) await interaction.deferReply({ flags: 64 });

        if (!precisaPermissao(ctx, 'ManageMessages') || !precisaBotPermissao(ctx, 'ManageMessages')) return;

        const qtd = isSlash ? interaction.options.getInteger('quantidade') : parseInt(args[0]);
        if (!qtd || qtd < 1 || qtd > 100) {
            const embed = aviso('Manda um número de **1 a 100**, por favor.');
            return safeReply(ctx, { embeds: [embed] });
        }

        if (!(await confirmar(ctx, `Apagar **${qtd}** mensagens desse canal? Não tem como desfazer!`))) return;

        const action = await revalidarAcao(ctx, 'ManageMessages');
        if (!action) return;

        const moderator = isSlash ? interaction.user : message.author;
        const canal = action.channel;
        let apagadas;
        try {
            apagadas = await canal.bulkDelete(isSlash ? qtd : qtd + 1, true);
        } catch (err) {
            const embed = erro(`Não consegui apagar. Detalhe: \`${err.message}\``);
            return safeReply(ctx, { embeds: [embed] });
        }
        const audit = await finalizeModeration({ store: db, client, guildId: canal.guild.id, moderatorId: moderator.id,
            targetId: canal.id, action: 'clear', reason: `Apagou ${apagadas.size} msgs`, moderatorUser: moderator,
            targetUser: { tag: 'canal', id: canal.id }, extra: `Apagou ${apagadas.size} mensagens` });
        const note = auditNote(audit);
        await safeReply(ctx, { embeds: [sucesso(`Pronto! Apaguei **${apagadas.size}** mensagens e deixei o chat limpinho. 🧹${note}`)] });
    },
};