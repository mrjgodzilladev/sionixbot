const { PermissionsBitField } = require('discord.js');
const { erro, safeReply } = require('./embed');

const pegarGuild = (ctx) => ctx.interaction?.guild || ctx.message?.guild;
const pegarMember = (ctx) => ctx.interaction?.member || ctx.message?.member;
const responder = (ctx, embed) => safeReply(ctx, { embeds: [embed] });

const nomesPermissoes = {
    'BanMembers': 'Banir Membros', 'KickMembers': 'Expulsar Membros',
    'ManageMessages': 'Gerenciar Mensagens', 'ModerateMembers': 'Castigar Membros',
    'ManageChannels': 'Gerenciar Canais', 'Administrator': 'Administrador',
    'ManageRoles': 'Gerenciar Cargos'
};

module.exports = {
    revalidarAcao: async (ctx, permission, targetId, botPermission = permission) => {
        const guild = pegarGuild(ctx);
        const source = ctx.interaction || ctx.message;
        const actorId = ctx.interaction?.user.id || ctx.message?.author.id;
        const channelId = source?.channelId;
        const deny = async () => {
            await responder(ctx, erro('As permissões ou o alvo mudaram. A ação foi cancelada.'));
            return null;
        };
        if (!guild || guild.id !== source.guildId || !actorId || !channelId) return deny();
        const flag = PermissionsBitField.Flags[permission];
        if (!flag) return deny();

        try {
            await guild.roles.fetch();
            const [actor, bot, channel, target] = await Promise.all([
                guild.members.fetch({ user: actorId, force: true }),
                guild.members.fetchMe({ force: true }),
                guild.channels.fetch(channelId, { force: true }),
                targetId && guild.members.fetch({ user: targetId, force: true }),
            ]);
            if (channel?.guildId !== guild.id || actor.id !== actorId
                || !actor.permissionsIn(channel).has(flag)
                || (botPermission && !bot.permissionsIn(channel).has(PermissionsBitField.Flags[botPermission]))) return deny();
            if (targetId && (!target || target.id !== targetId || target.guild.id !== guild.id
                || [actorId, bot.id, guild.ownerId].includes(target.id)
                || (actorId !== guild.ownerId && actor.roles.highest.comparePositionTo(target.roles.highest) <= 0)
                || bot.roles.highest.comparePositionTo(target.roles.highest) <= 0)) return deny();
            return { channel, target };
        } catch {
            return deny();
        }
    },
    precisaPermissao: (ctx, p) => {
        const member = pegarMember(ctx);
        const guild = pegarGuild(ctx);
        if (guild && member?.id === guild.ownerId) return true;

        if (!member?.permissions.has(PermissionsBitField.Flags[p])) {
            responder(ctx, erro(`Você não tem a permissão de **${nomesPermissoes[p] || p}** pra fazer isso. Pede pro admin do servidor te dar essa permissão!`));
            return false;
        }
        return true;
    },
    precisaBotPermissao: (ctx, p) => {
        const guild = pegarGuild(ctx);
        const canal = ctx.interaction?.channel || ctx.message?.channel;
        const bot = guild?.members?.me;

        if (bot?.permissions.has(PermissionsBitField.Flags.Administrator)) return true;

        if (!bot?.permissionsIn(canal).has(PermissionsBitField.Flags[p])) {
            responder(ctx, erro(`Eu não consigo fazer isso porque não tenho a permissão de **${nomesPermissoes[p] || p}** neste canal.\n\n**O que você pode fazer:** Peça para um admin subir meu cargo ou me dar essa permissão.`));
            return false;
        }
        return true;
    },
    podePunir: (ctx, alvo) => {
        const guild = pegarGuild(ctx);
        const autor = pegarMember(ctx);
        const bot = guild?.members?.me;
        const falhar = (m) => { responder(ctx, erro(m)); return false; };

        if (!alvo) return falhar('Não achei esse membro. Ele ainda tá no servidor?');
        if (alvo.id === autor.id) return falhar('Você não pode aplicar isso em você mesmo, né? 😅');
        if (alvo.id === bot.id) return falhar('Eu não posso aplicar isso em mim mesmo. 😅');
        if (alvo.id === guild.ownerId) return falhar('Não dá pra punir o dono do servidor, né?');
        if (autor.id !== guild.ownerId && autor.roles.highest.position <= alvo.roles.highest.position) return falhar('Você não pode punir alguém com cargo maior ou igual ao seu.');
        if (bot.roles.highest.position <= alvo.roles.highest.position) return falhar('Eu não posso punir essa pessoa porque o cargo dela é maior que o meu. Pede pro admin subir meu cargo na lista!');
        return true;
    },
    resolverMembro: async (ctx, input) => {
        const guild = pegarGuild(ctx);
        const id = String(input || '').replace(/[<@!>]/g, ''); if (!/^\d+$/.test(id)) return null;
        return guild.members.fetch(id).catch(() => null);
    }
};