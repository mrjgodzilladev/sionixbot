interface TicketIdentity {
    guild_id: string;
    channel_id: string;
    user_id: string;
    status: string;
}

interface TicketActor {
    guildId: string;
    channelId: string;
    userId: string;
    managesChannels: boolean;
    supportMember: boolean;
    botManagesChannel: boolean;
}

export function canCloseTicket(ticket: TicketIdentity | undefined, actor: TicketActor): boolean {
    return !!ticket && ticket.status === 'aberto' && ticket.guild_id === actor.guildId
        && ticket.channel_id === actor.channelId && actor.botManagesChannel
        && (ticket.user_id === actor.userId || (actor.supportMember && actor.managesChannels));
}

interface PanelIdentity {
    guild_id: string;
    channel_id: string;
    message_id: string;
    role_id: string;
}

export function matchesRolePanel(panel: PanelIdentity | undefined, request: PanelIdentity): boolean {
    return !!panel && panel.guild_id === request.guild_id && panel.channel_id === request.channel_id
        && panel.message_id === request.message_id && panel.role_id === request.role_id;
}
