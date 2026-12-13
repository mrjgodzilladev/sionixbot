const { revalidarAcao } = require('../../core/permissions');
const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { sucesso, erro, aviso, safeReply } = require('../../core/embed');
const { aguardar } = require('../../core/cooldown');
const db = require('../../core/database');

const SEND = PermissionFlagsBits.SendMessages;
const DESBLOQUEAR = ['unlock', 'desbloquear', 'destrancar', 'off'];

function previousValue(overwrite) {
    if (!overwrite) return 'null';
    if (overwrite.deny?.has?.(SEND)) return 'false';
    if (overwrite.allow?.has?.(SEND)) return 'true';
    return 'null';
}

module.exports = {
    categoria: 'Moderação',
    exemplo: '!lock (tranca) · !lock unlock (destrava) · /lock desativar:true',
    data: new SlashCommandBuilder().setName('lock').setDescription('Tranca ou destranca o canal para o @everyone').addBooleanOption(o => o.setName('desativar').setDescription('Destrancar o canal?').setRequired(false)),
    async execute({ client, interaction, message, args, isSlash }) {
        const ctx = { client, interaction, message };
        if (!await aguardar(ctx, 'lock', 3000)) return;
        if (isSlash) await interaction.deferReply({ flags: 64 });
        const action = await revalidarAcao(ctx, 'ManageChannels', undefined, 'ManageRoles');
        if (!action) return;

        const destrancar = isSlash
            ? !!interaction.options.getBoolean('desativar')
            : DESBLOQUEAR.includes(String(args?.[0] || '').toLowerCase());
        const canal = action.channel;
        const guildId = canal.guild.id;
        const everyoneId = guildId;

        let createdLockRecord = false;
        try {
            if (!destrancar) {
                // Preserva a permissão anterior do @everyone para restaurá-la
                // no desbloqueio — nunca remove uma restrição que existia antes.
                // claimLockState (INSERT OR IGNORE) fecha a corrida entre locks
                // concorrentes: só o primeiro a gravar define o valor anterior.
                if (!db.getLockState(guildId, canal.id)) {
                    let overwrite = canal.permissionOverwrites.cache.get(everyoneId);
                    if (!overwrite) {
                        overwrite = await canal.permissionOverwrites.fetch(everyoneId).catch(() => null);
                    }
                    createdLockRecord = db.claimLockState(guildId, canal.id, previousValue(overwrite)).changes === 1;
                }
                await canal.permissionOverwrites.edit(everyoneId, { SendMessages: false });
                await safeReply(ctx, { embeds: [sucesso('Canal trancado. Para destrancar, use `/lock desativar:true` ou `!lock unlock`.')] });
            } else {
                const saved = db.getLockState(guildId, canal.id);
                if (saved) {
                    // Conflito: se a permissão atual já não é o deny que nós
                    // aplicamos, outro administrador mexeu no canal desde o
                    // lock. Não sobrescrever — preservar revisão manual.
                    let currentOw = canal.permissionOverwrites.cache.get(everyoneId);
                    if (!currentOw) currentOw = await canal.permissionOverwrites.fetch(everyoneId).catch(() => null);
                    const stillLockedByUs = !!currentOw?.deny?.has?.(SEND);
                    if (!stillLockedByUs) {
                        // Conflito: não sobrescrever a alteração manual. Limpar o
                        // registro obsoleto para não prender o canal num loop de
                        // avisos — um novo /lock registra o estado atual.
                        db.clearLockState(guildId, canal.id);
                        return safeReply(ctx, { embeds: [aviso('A permissão do @everyone mudou desde o travamento (outro administrador alterou). Não sobrescrevi nada e limpei o registro do lock. Se quiser, tranque de novo para registrar o estado atual.')] });
                    }
                }
                const restore = saved
                    ? (saved.previous === 'true' ? true : saved.previous === 'false' ? false : null)
                    : null;
                await canal.permissionOverwrites.edit(everyoneId, { SendMessages: restore });
                if (saved) db.clearLockState(guildId, canal.id);
                const restoredNote = saved && saved.previous !== 'null'
                    ? ' A permissão anterior do @everyone foi restaurada.'
                    : '';
                await safeReply(ctx, { embeds: [sucesso(`Canal destrancado.${restoredNote}`)] });
            }
        } catch (err) {
            // Se ESTA chamada criou o registro e a edição falhou, desfazer o
            // registro para não deixar órfão com valor anterior obsoleto.
            if (createdLockRecord) {
                try { db.clearLockState(guildId, canal.id); } catch { /* best-effort */ }
            }
            return safeReply(ctx, { embeds: [erro(`Não consegui concluir a operação neste canal. Detalhe: \`${err.message}\``)] });
        }
    },
};
