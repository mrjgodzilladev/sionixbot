const { revalidarAcao } = require('../../core/permissions');
const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { logModeracao } = require('../../core/logs');
const { check } = require('../../core/cooldown');
const db = require('../../core/database');

module.exports = {
    categoria: 'Moderação',
    exemplo: '!unban 123456789',
    data: new SlashCommandBuilder().setName('unban').setDescription('Desbane um usuário pelo ID').addStringOption(o => o.setName('id').setDescription('ID do usuário').setRequired(true)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!check(isSlash ? interaction.user.id : message.author.id, 'unban', 3000)) return;
        if (isSlash) await interaction.deferReply({ flags: 64 });
        const action = await revalidarAcao(ctx, 'BanMembers');
        if (!action) return;

        const id = isSlash ? interaction.options.getString('id') : args[0];
        if (!/^\d+$/.test(id)) return safeReply(ctx, { content: 'ID inválido.' });

        try {
            const guild = isSlash ? interaction.guild : message.guild;
            const banido = await guild.bans.fetch({ user: id, force: true }).catch(error => {
                if (error.code === 10026) return null;
                throw error;
            });
            if (!banido) {
                const embed = erro('Esse usuário não está banido.');
                return safeReply(ctx, { embeds: [embed] });
            }

            if (!await revalidarAcao(ctx, 'BanMembers')) return;
            await guild.members.unban(id, `Desbanido por ${isSlash ? interaction.user.tag : message.author.tag}`);

            const embed = sucesso(`**${banido.user.tag}** foi desbanido.`);
            await safeReply(ctx, { embeds: [embed] });

            db.registrarAcao(guild.id, isSlash ? interaction.user.id : message.author.id, id, 'unban', 'Desbanido');
            await logModeracao(client, { guildId: (interaction || message).guildId, acao: 'Unban', moderador: isSlash ? interaction.user : message.author, alvo: banido.user, motivo: 'Desbanido' });
        } catch (err) {
            const embed = erro(`Erro ao desbanir: \`${err.message}\``);
            safeReply(ctx, { embeds: [embed] });
        }
    },
};