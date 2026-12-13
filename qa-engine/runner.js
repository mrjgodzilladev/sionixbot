'use strict';

const fs = require('node:fs');
const path = require('node:path');

const STATUSES = new Set(['PASS', 'FAIL', 'SKIPPED', 'BLOCKED', 'NOT_RUN']);
const PRESETTABLE = new Set(['SKIPPED', 'BLOCKED', 'NOT_RUN']);
const CLASSIFICATIONS = new Set(['synthetic', 'contract', 'real-automatable', 'real-human', 'blocked']);

// Executor de cenários do QA Engine. Vereditos honestos por construção:
// - status pré-registrado só pode ser SKIPPED/BLOCKED/NOT_RUN (PASS/FAIL
//   pré-registrado é fabricação ⇒ FAIL de protocolo);
// - run() que retorna undefined ou status fora do enum ⇒ FAIL;
// - run() só vira PASS retornando explicitamente {observed: string}.
async function runScenarios(scenarios, ctx = {}) {
    const results = [];
    for (const scenario of scenarios) {
        const base = { id: scenario.id, classification: scenario.classification, guild: scenario.guild || null };
        if (!CLASSIFICATIONS.has(scenario.classification)) {
            results.push({ ...base, status: 'FAIL', observed: `classificação inválida: ${String(scenario.classification)}`, evidence: null });
            continue;
        }
        if (scenario.status) {
            if (!PRESETTABLE.has(scenario.status)) {
                results.push({ ...base, status: 'FAIL', observed: `status pré-registrado inválido/fabricado: ${scenario.status}`, evidence: null });
            } else {
                results.push({ ...base, status: scenario.status, observed: scenario.observed || 'não executado nesta rodada', evidence: scenario.evidence || null });
            }
            continue;
        }
        if (typeof scenario.run !== 'function') {
            results.push({ ...base, status: 'FAIL', observed: 'cenário sem executor nem status honesto', evidence: null });
            continue;
        }
        try {
            const out = await scenario.run(ctx);
            if (!out || typeof out !== 'object' || typeof out.observed !== 'string' || !out.observed) {
                results.push({ ...base, status: 'FAIL', observed: 'run sem veredito observável explícito', evidence: null });
            } else if (out.status && !STATUSES.has(out.status)) {
                results.push({ ...base, status: 'FAIL', observed: `status retornado inválido: ${out.status}`, evidence: null });
            } else {
                results.push({ ...base, status: out.status || 'PASS', observed: out.observed, evidence: out.evidence || null });
            }
        } catch (error) {
            const { redact } = require('../dist/core/redact');
            results.push({ ...base, status: 'FAIL', observed: redact(String(error?.message || error)).slice(0, 300), evidence: null });
        }
    }
    const counts = {};
    for (const r of results) counts[r.status] = (counts[r.status] || 0) + 1;
    return { generatedAt: new Date().toISOString(), counts, results };
}

function writeReport(report, filePath) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
    try { fs.chmodSync(filePath, 0o600); } catch { /* arquivo novo já nasce 0600 via mode */ }
    return filePath;
}

module.exports = { runScenarios, writeReport };
