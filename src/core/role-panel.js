const { PermissionFlagsBits: P } = require('discord.js');

// Restrict self-service roles to ordinary channel and participation permissions.
const allowed = P.ViewChannel | P.SendMessages | P.SendMessagesInThreads | P.ReadMessageHistory
    | P.AddReactions | P.EmbedLinks | P.AttachFiles | P.UseExternalEmojis | P.UseExternalStickers
    | P.Connect | P.Speak | P.Stream | P.UseVAD | P.UseApplicationCommands
    | P.ChangeNickname | P.UseSoundboard | P.UseExternalSounds | P.SendVoiceMessages;

async function resolveRoleAction(interaction, roleId, creating = false) {
    const guild = interaction.guild;
    if (!guild || interaction.guildId !== guild.id || interaction.channel?.guildId !== guild.id) return null;
    // Fetch roles first so permission and hierarchy checks use their current definitions.
    const roles = await guild.roles.fetch();
    const [actor, bot, channels] = await Promise.all([
        guild.members.fetch({ user: interaction.user.id, force: true }),
        guild.members.fetchMe({ force: true }),
        guild.channels.fetch(),
    ]);
    const role = roles.get(roleId);
    if (!role || role.managed || role.id === guild.id || (role.permissions.bitfield & ~allowed) !== 0n) return null;
    if ([...channels.values()].some(channel => ((channel?.permissionOverwrites?.cache.get(roleId)?.allow.bitfield ?? 0n) & ~allowed) !== 0n)) return null;
    if (!bot.permissions.has(P.ManageRoles) || bot.roles.highest.comparePositionTo(role) <= 0) return null;
    if (creating && (!actor.permissions.has(P.ManageRoles)
        || (actor.id !== guild.ownerId && actor.roles.highest.comparePositionTo(role) <= 0))) return null;
    return { actor, role };
}

module.exports = { resolveRoleAction };
