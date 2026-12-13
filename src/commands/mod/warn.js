const { SlashCommandBuilder } = require('discord.js');
const { sucesso, erro, safeReply } = require('../../core/embed');
const { precisaPermissao, revalidarAcao, resolverMembro } = require('../../core/permissions');
const { finalizeModeration, auditNote } = require('../../core/moderation-audit');
const { aguardar } = require('../../core/cooldown');
const db = require('../../core/database');
const { redact } = require('../../core/redact');

module.exports = {
    categoria: 'Moderação', exemplo: '!warn @fulano spam',
    data: new SlashCommandBuilder().setName('warn').setDescription('Dá um aviso').addUserOption(o => o.setName('membro').setDescription('Quem?').setRequired(true)).addStringOption(o => o.setName('motivo').setDescription('Por quê?').setRequired(true)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!await aguardar(ctx, 'warn', 2000)) return;

        if (isSlash) await interaction.deferReply({ flags: 64 });

        if (!precisaPermissao(ctx, 'ModerateMembers')) return;

        const alvo = isSlash ? await resolverMembro(ctx, interaction.options.getUser('membro').id) : await resolverMembro(ctx, args[0]);
        const motivo = isSlash ? interaction.options.getString('motivo') : args.slice(1).join(' ');

        if (!alvo || !motivo) {
            const embed = erro('Faltou o membro ou o motivo.');
            return safeReply(ctx, { embeds: [embed] });
        }

        if (!await revalidarAcao(ctx, 'ModerateMembers', alvo.id, null)) return;

        const guild = isSlash ? interaction.guild : message.guild;
        const mod = isSlash ? interaction.user : message.author;
        const motivoSeguro = redact(String(motivo)).slice(0, 500);

        try {
            db.addWarn(guild.id, alvo.id, mod.id, motivoSeguro);
        } catch (err) {
            return safeReply(ctx, { embeds: [erro(`Não consegui registrar o aviso. Detalhe: \`${err.message}\``)] });
        }
        let total = '?';
        try { total = db.countWarns(guild.id, alvo.id); } catch { /* o aviso já foi gravado; a contagem é apenas exibição */ }

        await alvo.send({ embeds: [erro(`Você recebeu um aviso em **${guild.name}**.\n**Motivo:** ${motivoSeguro}\n**Total:** ${total}`)] }).catch(() => {});

        const audit = await finalizeModeration({ store: db, client, guildId: guild.id, moderatorId: mod.id,
            targetId: alvo.id, action: 'warn', reason: motivoSeguro, moderatorUser: mod, targetUser: alvo.user, extra: `Total: ${total}` });
        const note = auditNote(audit);
        await safeReply(ctx, { embeds: [sucesso(`**${alvo.user.tag}** levou aviso.\n**Motivo:** ${motivoSeguro}\n**Total:** ${total}${note}`)] });

    },
};
