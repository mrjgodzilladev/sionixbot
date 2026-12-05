const { PermissionFlagsBits: P } = require('discord.js');
const { createHash } = require('node:crypto');

// Restrict self-service roles to ordinary channel and participation permissions.
const allowed = P.ViewChannel | P.SendMessages | P.SendMessagesInThreads | P.ReadMessageHistory
    | P.AddReactions | P.EmbedLinks | P.AttachFiles | P.UseExternalEmojis | P.UseExternalStickers
    | P.Connect | P.Speak | P.Stream | P.UseVAD | P.UseApplicationCommands
    | P.ChangeNickname | P.UseSoundboard | P.UseExternalSounds | P.SendVoiceMessages;

function roleApproval(everyone, role, channels) {
    if (!everyone || (role.permissions.has(P.ViewChannel) && !everyone.permissions.has(P.ViewChannel))) return null;
    const overrides = [];
    for (const channel of channels.values()) {
        if (!channel?.permissionOverwrites) return null;
        const override = channel.permissionOverwrites.cache.get(role.id);
        if (!override) continue;
        const grant = override.allow.bitfield;
        const deny = override.deny.bitfield;
        if ((grant & ~allowed) || ((grant | deny) & P.ViewChannel)) return null;
        overrides.push([channel.id, grant.toString(), deny.toString()]);
    }
    return createHash('sha256').update(JSON.stringify([role.permissions.bitfield.toString(), overrides.sort()])).digest('hex');
}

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
    const approval = roleApproval(roles.get(guild.id), role, channels);
    if (!approval) return null;
    if (!bot.permissions.has(P.ManageRoles) || bot.roles.highest.comparePositionTo(role) <= 0) return null;
    if (creating && (!actor.permissions.has(P.ManageRoles)
        || (actor.id !== guild.ownerId && actor.roles.highest.comparePositionTo(role) <= 0))) return null;
    return { actor, role, approval };
}

module.exports = { resolveRoleAction, roleApproval };
