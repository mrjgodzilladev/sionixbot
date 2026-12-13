// GOV-018: o exemplo público de comando precisa funcionar com a arquitetura real.
const assert = require('node:assert/strict');
const { test } = require('node:test');

test('exemplo abracar: descreve o comando e responde ao /abracar', async () => {
    const cmd = require('../examples/comando-abracar');
    assert.equal(cmd.data.toJSON().name, 'abracar');
    let payload = null;
    await cmd.execute({
        isSlash: true,
        interaction: { user: { username: 'teste' }, reply: async (p) => { payload = p; } },
    });
    assert.match(payload.embeds[0].data.description, /abraço virtual/);
    // Fora do slash, o exemplo honesto é não responder nada.
    let replied = false;
    await cmd.execute({ isSlash: false, interaction: { reply: async () => { replied = true; } } });
    assert.equal(replied, false);
});
