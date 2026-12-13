/**
 * 🌀 LOGGER — log colorido e leve.
 */
const { redact, redactError } = require('./redact');
const C = { reset: '\x1b[0m', cinza: '\x1b[90m', vermelho: '\x1b[31m', verde: '\x1b[32m', amarelo: '\x1b[33m', magenta: '\x1b[35m', ciano: '\x1b[36m' };
function timestamp() { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }
function fmt(color, tag, args) {
    const safe = args.map(a => {
        if (a instanceof Error) return redactError(a);
        if (typeof a === 'string') return redact(a);
        if (a && typeof a === 'object') {
            try { return redact(JSON.stringify(a)); } catch { return redact(String(a)); }
        }
        return a;
    });
    return [`${C.cinza}[${timestamp()}]${C.reset}`, `${color}${tag.padEnd(5)}${C.reset}`, ...safe];
}
// Escrita protegida: stdout/stderr fechados (pipe encerrado pelo consumidor,
// ex.: `| head`) NÃO podem derrubar o processo nem virar loop de erros —
// em GOV-016 um boot com pipe truncado girou em EPIPE+redação por minutos.
function write(logger, color, tag, args) {
    try { logger(...fmt(color, tag, args)); } catch { /* saída fechada: logar não pode derrubar o bot */ }
}
module.exports = {
    info: (...a) => write(console.log, C.verde, 'INFO', a),
    warn: (...a) => write(console.log, C.amarelo, 'WARN', a),
    error: (...a) => write(console.error, C.vermelho, 'ERROR', a),
    debug: (...a) => { if (process.env.DEBUG === 'true') write(console.log, C.magenta, 'DEBUG', a); },
    boot: (...a) => write(console.log, C.ciano, 'BOOT', a),
};