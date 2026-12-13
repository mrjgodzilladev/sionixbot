// Política única de versões do Node.js suportadas (GOV-013C, V4-013-04).
// Pisos validados por major: 22.18.0, 24.0.0, 26.13.1 (matriz em
// NODE_COMPATIBILITY_REPORT.md). Linhas ímpares e futuras ficam de fora —
// `engines` sozinho é só um aviso no npm; os entrypoints recusam aqui,
// antes de abrir banco, migrar ou tentar qualquer conexão.

function supportedRuntime(version = process.version) {
    const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(String(version));
    if (!m) return false;
    const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const atLeast = (a, b, c) => major > a || (major === a && (minor > b || (minor === b && patch >= c)));
    if (major === 22) return atLeast(22, 18, 0);
    if (major === 24) return atLeast(24, 0, 0);
    if (major === 26) return atLeast(26, 13, 1);
    return false;
}

function assertSupportedRuntime(version = process.version) {
    if (!supportedRuntime(version)) {
        throw new Error(
            `SB-RUNTIME-001 — Node.js ${version} não é suportado pelo SionixBot. Use 22.18+, 24.x ou 26.13.1+ (veja README). Nada foi iniciado.`,
        );
    }
}

module.exports = { supportedRuntime, assertSupportedRuntime };
