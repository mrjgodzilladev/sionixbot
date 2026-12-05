const reservedKeys = new Set([
    'token', 'guildId', 'ownerId', 'ROOT', 'CONFIG_PATH',
    '__proto__', 'constructor', 'prototype',
]);

export function parseLocalConfig(source: string): Record<string, unknown> {
    let config: unknown;
    try {
        config = JSON.parse(source);
    } catch {
        throw new Error('config.json contém JSON inválido.');
    }
    if (typeof config !== 'object' || config === null || Array.isArray(config)) {
        throw new Error('config.json deve conter um objeto.');
    }
    for (const key of Object.keys(config)) {
        if (reservedKeys.has(key)) throw new Error('config.json contém uma chave reservada.');
    }
    return config as Record<string, unknown>;
}

type JsonObject = Record<string, unknown>;

function mergeKnown(defaults: JsonObject, local: JsonObject): JsonObject {
    const result: JsonObject = {};
    for (const [key, fallback] of Object.entries(defaults)) {
        const value = Object.hasOwn(local, key) ? local[key] : undefined;
        if (value === undefined) {
            result[key] = fallback;
        } else if (Array.isArray(fallback)) {
            if (!Array.isArray(value) || value.length > 25
                || value.some(item => typeof item !== 'string' || !item.trim() || item.length > 100)) {
                throw new Error('A configuração contém uma lista inválida.');
            }
            result[key] = value;
        } else if (typeof fallback === 'object' && fallback !== null) {
            if (typeof value !== 'object' || value === null || Array.isArray(value)) {
                throw new Error('A configuração contém uma seção inválida.');
            }
            result[key] = mergeKnown(fallback as JsonObject, value as JsonObject);
        } else {
            if (typeof value !== typeof fallback || (typeof value === 'number' && (!Number.isSafeInteger(value) || value < 0))
                || (typeof value === 'string' && value.length > 1000)) {
                throw new Error('A configuração contém um valor inválido.');
            }
            result[key] = value;
        }
    }
    return result;
}

export function guildSettings(defaults: JsonObject, local: JsonObject): JsonObject {
    const merged = mergeKnown(defaults, local);
    if (typeof merged.prefix !== 'string' || !/^\S{1,3}$/u.test(merged.prefix)) {
        throw new Error('O prefixo deve ter de 1 a 3 caracteres sem espaços.');
    }
    if (typeof merged.embedColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(merged.embedColor)) {
        throw new Error('A cor deve estar no formato hexadecimal #RRGGBB.');
    }
    const tempban = merged.tempban as JsonObject;
    if (tempban && (Number(tempban.defaultDays) < 1 || Number(tempban.maxDays) > 365
        || Number(tempban.defaultDays) > Number(tempban.maxDays))) {
        throw new Error('A configuração de tempban deve prever de 1 a 365 dias.');
    }
    return merged;
}
