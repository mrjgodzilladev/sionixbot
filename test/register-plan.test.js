// GOV-018: reconciliação do registro (comandos obsoletos removidos da guild).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { planRegistration } = require('../dist/register');

test('plan: cria novos, atualiza existentes e remove obsoletos por tipo+nome', () => {
    const existing = [
        { id: '1', name: 'ping', type: 1 },
        { id: '2', name: 'legado', type: 1 },
        { id: '3', name: 'ping', type: 2 }, // user-context homônimo: chave distinta
    ];
    const desired = [
        { name: 'ping', type: 1, description: 'nova' },
        { name: 'novo', type: 1 },
    ];
    const plan = planRegistration(existing, desired);
    assert.deepEqual(plan.create.map(c => c.name), ['novo']);
    assert.deepEqual(plan.patch, [{ id: '1', command: desired[0] }]);
    assert.deepEqual(plan.remove.map(c => c.name).sort(), ['legado', 'ping'], 'obsoleto slash e o context homônimo removidos');
});

test('plan: listas vazias e tipos ausentes (default 1) comportam-se', () => {
    assert.deepEqual(planRegistration([], []), { create: [], patch: [], remove: [] });
    const p = planRegistration([{ id: '9', name: 'x' }], [{ name: 'x' }]);
    assert.equal(p.patch.length, 1);
    assert.equal(p.remove.length, 0);
    const onlyRemove = planRegistration([{ id: '9', name: 'x', type: 1 }], []);
    assert.equal(onlyRemove.remove.length, 1);
});
