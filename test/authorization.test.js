const assert = require('node:assert/strict');
const { test } = require('node:test');
const { PermissionFlagsBits: P, PermissionsBitField } = require('discord.js');
const { canCloseTicket, matchesRolePanel } = require('../dist/core/authorization');
const { resolveRoleAction } = require('../dist/core/role-panel');

test('only the owner, authorized support, or an administrator may close an open ticket in its guild', () => {
    const ticket = { guild_id: 'guild', channel_id: 'channel', user_id: 'owner', status: 'aberto' };
    const actor = { guildId: 'guild', channelId: 'channel', userId: 'owner', botManagesChannel: true, managesChannels: false, supportMember: false, administrator: false };
    assert.equal(canCloseTicket(ticket, actor), true);
    assert.equal(canCloseTicket(ticket, { ...actor, userId: 'visitor' }), false);
    assert.equal(canCloseTicket(ticket, { ...actor, userId: 'admin', administrator: true }), true);
    assert.equal(canCloseTicket(ticket, { ...actor, userId: 'staff', supportMember: true, managesChannels: true }), true);
    assert.equal(canCloseTicket(ticket, { ...actor, userId: 'staff', supportMember: true }), false);
    assert.equal(canCloseTicket(ticket, { ...actor, guildId: 'other' }), false);
    assert.equal(canCloseTicket(ticket, { ...actor, botManagesChannel: false }), false);
    assert.equal(canCloseTicket({ ...ticket, status: 'fechado' }, actor), false);
});

test('legacy and copied role buttons do not match the registered panel', () => {
    const panel = { guild_id: 'g', channel_id: 'c', message_id: 'm', role_id: 'r' };
    assert.equal(matchesRolePanel(panel, panel), true);
    assert.equal(matchesRolePanel(undefined, panel), false);
    for (const key of Object.keys(panel)) {
        assert.equal(matchesRolePanel(panel, { ...panel, [key]: 'different' }), false);
    }
});

test('role permission and hierarchy revocations are checked on subsequent requests', async () => {
    const role = { id: 'r', permissions: new PermissionsBitField(P.ViewChannel) };
    const everyone = { id: 'g', permissions: new PermissionsBitField(P.ViewChannel) };
    const channels = new Map();
    let actorManagesRoles = true;
    let hierarchy = 1;
    const actor = { id: 'member', permissions: { has: () => actorManagesRoles }, roles: { highest: { comparePositionTo: () => hierarchy } } };
    const bot = { ...actor, permissions: { has: (flag) => flag === P.ManageRoles } };
    const guild = {
        id: 'g', ownerId: 'owner',
        roles: { fetch: async () => new Map([['r', role], ['g', everyone]]) },
        channels: { fetch: async () => channels },
        members: { fetch: async () => actor, fetchMe: async () => bot },
    };
    const interaction = { guild, guildId: 'g', channel: { guildId: 'g' }, user: { id: actor.id } };
    assert.ok(await resolveRoleAction(interaction, role.id, true));
    actorManagesRoles = false;
    assert.equal(await resolveRoleAction(interaction, role.id, true), null);
    const approved = await resolveRoleAction(interaction, role.id);
    assert.ok(approved);
    everyone.permissions.remove(P.ViewChannel);
    assert.equal(await resolveRoleAction(interaction, role.id), null);
    everyone.permissions.add(P.ViewChannel);
    const override = { allow: new PermissionsBitField(P.ViewChannel), deny: new PermissionsBitField() };
    channels.set('private', { id: 'private', permissionOverwrites: { cache: new Map([['r', override]]) } });
    assert.equal(await resolveRoleAction(interaction, role.id), null);
    override.allow = new PermissionsBitField(P.SendMessages);
    assert.notEqual((await resolveRoleAction(interaction, role.id)).approval, approved.approval);
    role.permissions.bitfield |= P.ManageWebhooks;
    assert.equal(await resolveRoleAction(interaction, role.id), null);
    role.permissions.bitfield = P.ViewChannel;
    hierarchy = 0;
    assert.equal(await resolveRoleAction(interaction, role.id), null);
});
