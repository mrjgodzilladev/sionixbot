const fs = require('node:fs');
const path = require('node:path');
const { parseLocalConfig } = require('./config-contract');
const { readSettings, saveSettings, validId, validateSettings } = require('./guild-settings');
const defaults = require('../../config.example.json');

const ROOT = path.join(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });

const guildId = process.env.GUILD_ID || null;
function forGuild(id) {
    return readSettings(id && require('./database'), id).settings;
}

function updateGuild(id, update) {
    if (!validId(id)) throw new Error('Servidor inválido.');
    const store = require('./database');
    const { settings, revision } = readSettings(store, id);
    update(settings);
    if (!saveSettings(store, id, revision, settings)) throw new Error('A configuração mudou. Tente novamente.');
}

function importLegacy() {
    if (process.env.IMPORT_LEGACY_CONFIG !== '1') return;
    if (!validId(guildId)) throw new Error('Defina o GUILD_ID correto para importar a configuração legada.');
    const file = path.join(ROOT, 'config.json');
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 32768) throw new Error('O arquivo legado deve ter até 32 KiB.');
    const local = parseLocalConfig(fs.readFileSync(file, 'utf8'));
    require('./database').importSettings(guildId, validateSettings(local));
}

module.exports = {
    ROOT, guildId, token: process.env.DISCORD_TOKEN,
    embedColor: defaults.embedColor, emoji: defaults.emoji,
    forGuild, updateGuild, importLegacy,
};
