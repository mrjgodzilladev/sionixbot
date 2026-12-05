const { parseLocalConfig, guildSettings } = require('./config-contract');
const defaults = require('../../config.example.json');

const validId = value => typeof value === 'string' && /^\d{17,20}$/.test(value);
const validateSettings = value => guildSettings(defaults, value);

function readSettings(store, guild) {
    const row = guild && store.getSettingsSnapshot(guild);
    return {
        settings: validateSettings(row ? parseLocalConfig(row.settings) : {}),
        revision: row?.revision ?? 0,
    };
}

function saveSettings(store, guild, revision, settings) {
    if (!validId(guild)) throw new Error('Servidor inválido.');
    return store.replaceSettings(guild, revision, validateSettings(settings));
}

module.exports = { readSettings, saveSettings, validId, validateSettings };
