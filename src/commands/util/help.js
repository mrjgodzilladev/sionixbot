const { SlashCommandBuilder, ActionRowBuilder, StringSelectMenuBuilder } = require('discord.js');
const { base } = require('../../core/embed');
const config = require('../../core/config');
const { aguardar } = require('../../core/cooldown');

module.exports = {
    categoria: 'Util',
    exemplo: '!help ou /help',
    data: new SlashCommandBuilder().setName('help').setDescription('Mostra a lista de comandos').addStringOption(o => o.setName('comando').setDescription('Ver detalhes de um comando').setRequired(false)),
    async execute({ client, interaction, message, args, isSlash }) {
        if (!await aguardar({ interaction, message }, 'help', 2000)) return;
        const settings = config.forGuild(interaction?.guildId || message?.guildId);
        const prefix = settings.prefix || '!';
        const moduleOf = { 'ticket-painel': 'tickets', giveaway: 'giveaway' };
        const disponivel = (cmd) => {
            const mod = moduleOf[cmd.data.name];
            return !mod || settings.modules?.[mod] !== false;
        };
        const alvo = isSlash ? interaction.options.getString('comando') : args[0];

        if (alvo) {
            const cmd = client.commands.get(alvo.toLowerCase());
            if (!cmd) return isSlash ? interaction.reply({ content: 'Comando não encontrado.', flags: 64 }) : message.reply('Comando não encontrado.');
            if (!disponivel(cmd)) {
                const texto = `O comando \`${cmd.data.name}\` está desativado neste servidor (módulo desligado). Um administrador pode reativá-lo em /config.`;
                return isSlash ? interaction.reply({ content: texto, flags: 64 }) : message.reply(texto);
            }
            const exemplo = (cmd.exemplo || `!${cmd.data.name}`).replace(/^!/, prefix);
            const embed = base({ titulo: `Comando: ${cmd.data.name}`, campos: [
                    { name: '📝 O que faz', value: cmd.data.description || 'Sem descrição.', inline: false },
                    { name: '📂 Categoria', value: cmd.categoria || 'Outros', inline: true },
                    { name: '💡 Exemplo', value: `\`${exemplo}\``, inline: true }
                ]});
            return isSlash ? interaction.reply({ embeds: [embed] }) : message.reply({ embeds: [embed] });
        }

        const visible = [...client.commands.values()].filter(disponivel);
        const cats = new Map();
        for (const c of visible) {
            const cat = c.categoria || 'Outros';
            if (!cats.has(cat)) cats.set(cat, []);
            cats.get(cat).push(c.data.name);
        }

        const embed = base({ titulo: 'Central de Ajuda', descricao: `Olá! Eu sou o SionixBot 🌀\nTenho **${visible.length}** comandos disponíveis neste servidor.\nPrefixo: \`${prefix}\` (ou use os comandos de barra /)`, campos: [...cats.entries()].map(([cat, cmds]) => ({ name: `📂 ${cat}`, value: cmds.map(c => `\`${c}\``).join(' • ') })) });
        let comps = [];
        if (isSlash) {
            comps = [new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId('help:selecionar').setPlaceholder('Ver detalhes...').addOptions(visible.slice(0, 25).map(c => ({ label: c.data.name, description: (c.data.description || '').slice(0, 100), value: c.data.name }))))];
        }
        return isSlash ? interaction.reply({ embeds: [embed], components: comps }) : message.reply({ embeds: [embed] });
    }
};