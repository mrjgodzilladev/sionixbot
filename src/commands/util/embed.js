const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const { erro, safeReply } = require('../../core/embed');
const { confirmar } = require('../../core/confirm');
const { revalidarAcao } = require('../../core/permissions');
const { check } = require('../../core/cooldown');
const config = require('../../core/config');

module.exports = {
    categoria: 'Util',
    exemplo: '/embed',
    data: new SlashCommandBuilder()
        .setName('embed')
        .setDescription('Cria uma mensagem formatada')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
        .addStringOption(o => o.setName('titulo').setDescription('Título do embed').setMaxLength(256).setRequired(true))
        .addStringOption(o => o.setName('descricao').setDescription('Texto principal').setMaxLength(4000).setRequired(true))
        .addStringOption(o => o.setName('cor').setDescription('Cor em HEX (ex: #FF0000)').setRequired(false))
        .addStringOption(o => o.setName('rodape').setDescription('Texto do rodapé').setMaxLength(512).setRequired(false))
        .addStringOption(o => o.setName('imagem').setDescription('URL de uma imagem').setMaxLength(512).setRequired(false)),

    async execute({ interaction, isSlash }) {
        if (!isSlash) return;
        if (!check(interaction.user.id, 'embed', 3000)) return;

        await interaction.deferReply({ flags: 64 });
        const ctx = { interaction };
        if (!await revalidarAcao(ctx, 'ManageMessages', undefined, 'EmbedLinks')) return;

        const titulo = interaction.options.getString('titulo');
        const descricao = interaction.options.getString('descricao');
        let cor = interaction.options.getString('cor') || config.embedColor;
        const rodape = interaction.options.getString('rodape') || 'SionixBot 🌀';
        const imagem = interaction.options.getString('imagem');

        // Validação simples da cor (precisa ter # + 6 caracteres)
        const regexHex = /^#[0-9A-F]{6}$/i;
        if (!regexHex.test(cor)) {
            cor = config.embedColor; // Se o cara digitar errado, usa a cor padrão
        }

        const embed = new EmbedBuilder()
            .setColor(cor)
            .setTitle(titulo)
            .setDescription(descricao)
            .setFooter({ text: rodape })
            .setTimestamp();

        if (imagem) {
            let url;
            try { url = new URL(imagem); } catch {}
            if (url?.protocol !== 'https:' || url.username || url.password) {
                return safeReply(ctx, { embeds: [erro('A imagem precisa de um endereço HTTPS válido.')] });
            }
            embed.setImage(url.href);
        }
        if (!await confirmar(ctx, 'Publicar esta mensagem no canal?', [embed])) return;
        const action = await revalidarAcao(ctx, 'ManageMessages', undefined, 'EmbedLinks');
        if (!action) return;
        await action.channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
        return safeReply(ctx, { content: 'Mensagem publicada.', embeds: [], components: [] });
    },
};
