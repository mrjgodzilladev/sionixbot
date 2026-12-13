const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { base, sucesso, erro } = require('../../core/embed');
const { revalidarAcao } = require('../../core/permissions');
const config = require('../../core/config');

const textChannel = option => option.setName('canal').setDescription('Canal')
    .addChannelTypes(ChannelType.GuildText).setRequired(true);

module.exports = {
    categoria: 'Config',
    exemplo: '/config ver',
    data: new SlashCommandBuilder().setName('config').setDescription('Configura este servidor')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
        .addSubcommand(sub => sub.setName('ver').setDescription('Mostra a configuração atual'))
        .addSubcommand(sub => sub.setName('setlogs').setDescription('Define o canal de logs').addChannelOption(textChannel))
        .addSubcommand(sub => sub.setName('setwelcome').setDescription('Define o canal de boas-vindas').addChannelOption(textChannel))
        .addSubcommand(sub => sub.setName('setsugestoes').setDescription('Define o canal de sugestões').addChannelOption(textChannel))
        .addSubcommand(sub => sub.setName('setprefix').setDescription('Define o prefixo')
            .addStringOption(o => o.setName('prefixo').setDescription('De 1 a 3 caracteres').setRequired(true).setMinLength(1).setMaxLength(3)))
        .addSubcommand(sub => sub.setName('setticket').setDescription('Define a equipe de suporte')
            .addRoleOption(o => o.setName('cargo_suporte').setDescription('Equipe de suporte').setRequired(true))
            .addChannelOption(o => o.setName('categoria').setDescription('Categoria dos tickets').addChannelTypes(ChannelType.GuildCategory)))
        .addSubcommand(sub => sub.setName('setmodulo').setDescription('Ativa ou desativa um módulo do bot')
            .addStringOption(o => o.setName('modulo').setDescription('Qual módulo')
                .addChoices(
                    { name: 'Atendimento (tickets)', value: 'tickets' },
                    { name: 'Sorteios', value: 'giveaway' },
                    { name: 'Moderação de mensagens (AutoMod)', value: 'automod' },
                ).setRequired(true))
            .addBooleanOption(o => o.setName('ativo').setDescription('Ativar?').setRequired(true))),

    async execute({ interaction }) {
        if (!interaction?.guildId) return;
        await interaction.deferReply({ flags: 64 });
        if (!await revalidarAcao({ interaction }, 'ManageGuild', undefined, null)) return;
        const guild = interaction.guild;
        const sub = interaction.options.getSubcommand();
        if (sub === 'ver') {
            const cfg = config.forGuild(guild.id);
            const channel = id => id ? `<#${id}>` : 'Indisponível';
            return interaction.editReply({ embeds: [base({
                titulo: 'Configurações deste servidor',
                campos: [
                    { name: 'Prefixo', value: `\`${cfg.prefix}\`` },
                    { name: 'Logs', value: channel(cfg.logs.channelId) },
                    { name: 'Boas-vindas', value: channel(cfg.welcome.channelId) },
                    { name: 'Sugestões', value: channel(cfg.sugestoes.channelId) },
                    { name: 'Suporte', value: cfg.tickets.supportRoleId ? `<@&${cfg.tickets.supportRoleId}>` : 'Pendente' },
                    { name: 'Categoria dos tickets', value: cfg.tickets.categoryId ? `<#${cfg.tickets.categoryId}>` : 'Não definida (tickets na raiz do servidor)' },
                    { name: 'Módulos', value: `Atendimento: ${cfg.modules?.tickets === false ? 'desativado' : 'ativo'} · Sorteios: ${cfg.modules?.giveaway === false ? 'desativado' : 'ativo'} · Moderação de mensagens: ${cfg.modules?.automod === false ? 'desativado' : 'ativo'}` },
                ],
            })] });
        }

        const sections = { setlogs: 'logs', setwelcome: 'welcome', setsugestoes: 'sugestoes' };
        const section = sections[sub];
        if (section) {
            const id = interaction.options.getChannel('canal').id;
            const [channel, bot] = await Promise.all([guild.channels.fetch(id, { force: true }), guild.members.fetchMe({ force: true })]);
            if (channel?.guildId !== guild.id || !bot.permissionsIn(channel).has([
                PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks,
            ])) return interaction.editReply({ embeds: [erro('Escolha um canal deste servidor onde eu possa enviar embeds.')] });
            if (!await revalidarAcao({ interaction }, 'ManageGuild', undefined, null)) return;
            config.updateGuild(guild.id, cfg => {
                cfg[section].channelId = channel.id;
                if (section !== 'sugestoes') cfg[section].enabled = true;
            });
        } else if (sub === 'setprefix') {
            const prefix = interaction.options.getString('prefixo');
            if (!/^\S{1,3}$/u.test(prefix)) return interaction.editReply({ embeds: [erro('Escolha um prefixo sem espaços.')] });
            config.updateGuild(guild.id, cfg => { cfg.prefix = prefix; });
        } else if (sub === 'setmodulo') {
            const modulo = interaction.options.getString('modulo');
            const ativo = interaction.options.getBoolean('ativo');
            if (!['tickets', 'giveaway', 'automod'].includes(modulo)) {
                return interaction.editReply({ embeds: [erro('Módulo inválido.')] });
            }
            if (!await revalidarAcao({ interaction }, 'ManageGuild', undefined, null)) return;
            config.updateGuild(guild.id, cfg => {
                cfg.modules = { ...(cfg.modules || {}), [modulo]: ativo };
            });
        } else if (sub === 'setticket') {
            const role = await guild.roles.fetch(interaction.options.getRole('cargo_suporte').id, { force: true });
            const category = interaction.options.getChannel('categoria');
            if (!role || role.id === guild.id || role.managed || (category && category.guildId !== guild.id)) {
                return interaction.editReply({ embeds: [erro('Selecione o cargo de suporte e a categoria deste servidor.')] });
            }
            if (!await revalidarAcao({ interaction }, 'ManageGuild', undefined, null)) return;
            config.updateGuild(guild.id, cfg => {
                cfg.tickets.supportRoleId = role.id;
                cfg.tickets.categoryId = category?.id || '';
            });
        } else {
            return;
        }
        return interaction.editReply({ embeds: [sucesso('Configuração salva.')] });
    },
};
