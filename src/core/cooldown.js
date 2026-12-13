const { aviso, safeReply } = require('./embed');

const cache = new Map();
function check(u, c, ms = 3000) {
    const key = `${u}:${c}`; const now = Date.now();
    if (cache.has(key) && now < cache.get(key)) return false;
    cache.set(key, now + ms);
    if (cache.size > 5000) cache.delete(cache.keys().next().value);
    return true;
}

// Igual a check(), mas explica a espera em vez de falhar em silêncio
// (a pessoa chamou o comando e precisa saber que ele foi recebido).
// No transporte por prefixo a resposta seria PÚBLICA — repetir avisos a cada
// tentativa viraria spam no canal. Nesses casos o bloqueio é silencioso
// (janela curta de 2–5 s); o aviso visível fica para interações (epêmeras).
async function aguardar(ctx, comando, ms = 3000) {
    const userId = ctx?.interaction?.user?.id || ctx?.message?.author?.id;
    if (check(userId, comando, ms)) return true;
    if (ctx?.interaction) {
        await safeReply(ctx, { embeds: [aviso('Calma aí — você usou este comando há pouco. Aguarde alguns segundos e tente de novo.')] }).catch(() => {});
    }
    return false;
}

module.exports = { check, aguardar };
