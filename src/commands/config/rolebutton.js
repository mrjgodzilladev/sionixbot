const { SlashCommandBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } = require('discord.js');
const db = require('../../core/database');
const { resolveRoleAction } = require('../../core/role-panel');
const { base, erro } = require('../../core/embed');

module.exports = {
    categoria: 'Config', exemplo: '/rolebutton',
    data: new SlashCommandBuilder().setName('rolebutton').setDescription('Cria um botão para dar/remover cargo').setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles).addRoleOption(o => o.setName('cargo').setDescription('Cargo').setRequired(true)).addStringOption(o => o.setName('texto').setDescription('Texto do botão').setMaxLength(80).setRequired(true)),
    async execute({ interaction, isSlash }) {
        if (!isSlash || !interaction.guildId) return;
        await interaction.deferReply({ flags: 64 });
        const cargo = interaction.options.getRole('cargo');
        const texto = interaction.options.getString('texto');

        const action = cargo && await resolveRoleAction(interaction, cargo.id, true);
        if (!action) {
            return interaction.editReply({ embeds: [erro('Este cargo não pode ser distribuído. Confira as permissões e a hierarquia.')] });
        }

        const embed = base({ titulo: 'Pegue seu cargo', descricao: `Clique abaixo para pegar o cargo **${cargo.name}**.` });
        const botao = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`role:${cargo.id}`).setLabel(texto).setStyle(ButtonStyle.Primary));

        const panel = await interaction.channel.send({ embeds: [embed], components: [botao] });
        try {
            db.registerRolePanel(interaction.guildId, interaction.channelId, panel.id, cargo.id, action.approval);
        } catch (error) {
            await panel.delete().catch(() => {});
            throw error;
        }
        await interaction.editReply({ content: '✅ Painel criado!' });
    },
};
