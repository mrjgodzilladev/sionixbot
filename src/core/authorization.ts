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
    administrator: boolean;
    botManagesChannel: boolean;
}

// Política única de encerramento (botão e Studio):
// dono do ticket, membro do cargo de suporte com Gerenciar Canais no canal,
// ou administrador — sinalizado pelo chamador como Gerenciar Servidor E
// Gerenciar Canais efetivo no canal (close.js). Sempre exige ticket aberto
// na guild/canal de origem e bot capaz de gerenciar o canal.
export function canCloseTicket(ticket: TicketIdentity | undefined, actor: TicketActor): boolean {
    return !!ticket && ticket.status === 'aberto' && ticket.guild_id === actor.guildId
        && ticket.channel_id === actor.channelId && actor.botManagesChannel
        && (ticket.user_id === actor.userId || (actor.supportMember && actor.managesChannels) || actor.administrator);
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
