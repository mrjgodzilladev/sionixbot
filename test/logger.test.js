// GOV-016 Onda 2: logger não pode virar loop de CPU/falha com stdout fechado.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { spawn } = require('node:child_process');
const { join } = require('node:path');
const { redact } = require('../dist/core/redact');

test('redact caps work on huge inputs while still redacting the head', () => {
    const huge = 'x'.repeat(60000) + ' Bot abcdefghij.klmnop.qrstuvwxyz0123456789';
    const out = redact(huge);
    assert.ok(out.length <= 8210, `bounded output (${out.length})`);
    const withToken = 'DISCORD_TOKEN=segredo123456 ' + 'y'.repeat(30000);
    const redacted = redact(withToken);
    assert.ok(!redacted.includes('segredo123456'));
    assert.ok(redacted.includes('[REDACTED]'));
});

test('logger survives closed stdout without spinning or dying', async () => {
    const loggerPath = join(__dirname, '..', 'dist', 'core', 'logger.js');
    const script = `
        const log = require(${JSON.stringify(loggerPath)});
        for (let i = 0; i < 300; i++) log.error('erro sintético ' + i, new Error('falha ' + i));
        log.info('FIM-DE-LOG');
        process.stderr.write('FILHO_OK');
    `;
    const child = spawn(process.execPath, ['-e', script], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.destroy(); // consumidor fechou o pipe (como `| head` encerrando)
    let stderr = '';
    child.stderr.on('data', d => { stderr += d; });
    const code = await Promise.race([
        new Promise(r => child.on('close', r)),
        new Promise(r => setTimeout(() => { child.kill('SIGKILL'); r('timeout'); }, 15000)),
    ]);
    assert.equal(code, 0, `child exit=${code} stderr=${stderr.slice(0, 200)}`);
    assert.match(stderr, /FILHO_OK/);
});

test('redact boundaries: secret straddling the cut is fully redacted; oversized input is omitted whole', () => {
    const token = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJ.klmnop.qrstuvwxyz0123456789abcd';
    const crossing = 'x'.repeat(8180) + ' Bot ' + token + ' ' + 'y'.repeat(5000);
    const out1 = redact(crossing);
    assert.ok(!out1.includes(token), 'crossing-boundary token must not survive partially');
    assert.ok(!out1.includes(token.slice(0, 20)), 'no usable fragment either');
    const huge = 'z'.repeat(70000) + ' Bot ' + token;
    const out2 = redact(huge);
    assert.ok(!out2.includes(token));
    assert.match(out2, /omitido/);
    assert.ok(out2.length < 200);
});
