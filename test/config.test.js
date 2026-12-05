const assert = require('node:assert/strict');
const { test } = require('node:test');
const { parseLocalConfig } = require('../dist/core/config-contract');

const example = require('../config.example.json');

test('accepts the shipped example without loading the bot', () => {
    assert.deepEqual(parseLocalConfig(JSON.stringify(example)), example);
});

test('rejects malformed JSON and non-object configuration', () => {
    assert.throws(() => parseLocalConfig('{'), /JSON inválido/);
    for (const input of ['null', '[]', 'false', '"config"']) {
        assert.throws(() => parseLocalConfig(input), /deve conter um objeto/);
    }
});

test('rejects overrides and prototype keys without exposing their values', () => {
    for (const key of ['token', 'guildId', 'ownerId', 'ROOT', 'CONFIG_PATH', '__proto__', 'constructor', 'prototype']) {
        assert.throws(() => parseLocalConfig(`{"${key}":"synthetic-value"}`), {
            message: 'config.json contém uma chave reservada.',
        });
    }
});

test('guild config rejects malformed sections, invalid prefixes and unbounded tempbans', () => {
    const { guildSettings } = require('../dist/core/config-contract');
    assert.equal(guildSettings(example, {}).prefix, example.prefix);
    assert.throws(() => guildSettings(example, { prefix: ' ' }), /prefixo/);
    assert.throws(() => guildSettings(example, { tickets: null }), /seção/);
    assert.throws(() => guildSettings(example, { tempban: { maxDays: 1000 } }), /tempban/);
});
