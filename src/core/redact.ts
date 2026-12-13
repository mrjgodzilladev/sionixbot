// Redação de segredos em diagnósticos (logs/stacks). Padrões conservadores:
// texto comum não é alterado; atribuições de credenciais e formatos de token
// conhecidos são substituídos por [REDACTED].
const patterns: RegExp[] = [
    /[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{6}\.[A-Za-z0-9_-]{20,}/g, // token Discord (3 partes)
    /mfa\.[A-Za-z0-9_-]+/gi,                                     // token MFA
    /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,        // JWT
    /\b(?:DISCORD_TOKEN|STUDIO_CLIENT_SECRET|CLIENT_SECRET|API_KEY|SECRET|TOKEN|PASSWORD)\s*[:=]\s*\S+/gi,
    /\bAuthorization\s*[:=]\s*\S+(?:\s+\S+)?/gi,
    /Bearer\s+\S+/gi,
];
const jsonSecret = /("(?:token|secret|password|passwd|client_secret|api_key|authorization)"\s*:\s*")[^"]*(")/gi;

export function redact(value: string): string {
    let text = String(value);
    for (const pattern of patterns) text = text.replace(pattern, '[REDACTED]');
    text = text.replace(jsonSecret, '$1[REDACTED]$2');
    return text;
}

export function redactError(error: unknown): string {
    if (error instanceof Error) return redact(`${error.message}\n${error.stack || ''}`);
    return redact(String(error));
}
