// Exemplo didático de comando — NÃO é registrado automaticamente.
//
// Para usar: copie este arquivo para src/commands/util/abracar.js
// e troque a linha do require abaixo para
//   require('../../core/embed')
// (o caminho com dist/ é para este arquivo rodar da pasta examples/).
// Rode `npm run build`, registre os comandos de novo
// (`npm run commands:register -- --guild SEU_ID --app ID_DA_APLICACAO`)
// e reinicie o bot. Depois digite /abracar no Discord.
//
// Ele segue o mesmo contrato dos comandos reais (veja
// src/commands/util/ping.js): `data` descreve o comando e
// `execute({ client, interaction, message, isSlash })` faz a ação.
const { SlashCommandBuilder } = require('discord.js');
const { sucesso } = require('../dist/core/embed');

module.exports = {
    categoria: 'Diversão',
    exemplo: '/abracar',
    data: new SlashCommandBuilder()
        .setName('abracar')
        .setDescription('Manda um abraço virtual para a comunidade'),
    async execute({ interaction, isSlash }) {
        if (!isSlash) return; // este exemplo só responde ao comando de barra (/abracar).
        const who = interaction?.user?.username ? `@${interaction.user.username}` : 'alguém';
        await interaction.reply({ embeds: [sucesso(`${who} recebeu um abraço virtual!`)] });
    },
};
