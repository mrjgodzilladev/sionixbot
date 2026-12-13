'use strict';

// Limpeza controlada: só toca recursos marcados qaCreated pelo simulador.
// Padrão é dry-run (apenas lista o plano). Execução exige autorização explícita.
const KIND_ORDER = { channel: 0, role: 1, guild: 2 };

function planCleanup(sim) {
    // Filhos antes dos pais: canais/cargos antes da guild que os contém.
    return sim.createdResources
        .filter(r => r.qaCreated)
        .map(r => ({ action: 'delete', ...r }))
        .sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9));
}

function executeCleanup(sim, { authorize = false } = {}) {
    const plan = planCleanup(sim);
    if (authorize !== true) {
        return { dryRun: true, planned: plan.length, removed: 0, plan };
    }
    let removed = 0;
    for (const item of plan) {
        const guild = sim.guilds.get(item.guildId);
        if (!guild) continue;
        // Identidade do objeto: só deleta se o recurso atual é o mesmo que o
        // QA Engine criou (protege contra colisão de id com recurso externo).
        const current = item.kind === 'guild' ? guild
            : item.kind === 'channel' ? guild.channels.get(item.id)
            : item.kind === 'role' ? guild.roles.get(item.id) : undefined;
        if (!item.ref || current !== item.ref) continue; // sem identidade comprovada, não deleta
        if (item.kind === 'channel' && guild.channels.delete(item.id)) removed++;
        if (item.kind === 'role' && guild.roles.delete(item.id)) removed++;
        if (item.kind === 'guild' && sim.guilds.delete(item.id)) removed++;
    }
    sim.createdResources = sim.createdResources.filter(r => {
        const guild = sim.guilds.get(r.guildId);
        if (r.kind === 'guild') return sim.guilds.has(r.id);
        if (!guild) return false;
        if (r.kind === 'channel') return guild.channels.has(r.id);
        if (r.kind === 'role') return guild.roles.has(r.id);
        return true;
    });
    return { dryRun: false, planned: plan.length, removed, plan };
}

module.exports = { planCleanup, executeCleanup };
