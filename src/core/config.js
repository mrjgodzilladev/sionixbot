const fs = require('node:fs');
const path = require('node:path');
const { parseLocalConfig, guildSettings } = require('./config-contract');
const defaults = require('../../config.example.json');

const ROOT = path.join(__dirname, '..', '..');
require('dotenv').config({ path: path.join(ROOT, '.env') });

const guildId = process.env.GUILD_ID || null;
const validId = value => typeof value === 'string' && /^\d{17,20}$/.test(value);
const validate = value => guildSettings(defaults, value);

function forGuild(id) {
    const json = id && require('./database').getSettings(id);
    return validate(json ? parseLocalConfig(json) : {});
}

function updateGuild(id, update) {
    if (!validId(id)) throw new Error('Servidor inválido.');
    const config = forGuild(id);
    update(config);
    require('./database').putSettings(id, validate(config));
}

function importLegacy() {
    if (process.env.IMPORT_LEGACY_CONFIG !== '1') return;
    if (!validId(guildId)) throw new Error('Defina o GUILD_ID correto para importar a configuração legada.');
    const file = path.join(ROOT, 'config.json');
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 32768) throw new Error('O arquivo legado deve ter até 32 KiB.');
    const local = parseLocalConfig(fs.readFileSync(file, 'utf8'));
    require('./database').importSettings(guildId, validate(local));
}

module.exports = {
    ROOT, guildId, token: process.env.DISCORD_TOKEN,
    embedColor: defaults.embedColor, emoji: defaults.emoji,
    forGuild, updateGuild, importLegacy,
};
