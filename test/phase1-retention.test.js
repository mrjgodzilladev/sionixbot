const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { execFileSync } = require('node:child_process');
const { createStore, capacityReport } = require('../dist/core/store');

test('capacity report inventories tables, rows and logical size without exposing values', () => {
    const db = createStore(':memory:');
    try {
        db.addWarn('guild', 'user-1', 'mod-1', 'motivo sintético 1');
        db.addWarn('guild', 'user-2', 'mod-1', 'motivo sintético 2');
        db.createTicket('guild', 'chan-1', 'user-1', 'Suporte');
        db.createTicket('guild', 'chan-2', 'user-2', 'Suporte');
        db.closeTicket('guild', 'chan-1', 'mod-1', 'encerrado sintético');
        db.registrarAcao('guild', 'mod-1', 'user-1', 'warn', 'motivo sintético 1');
        db.registrarAcao('guild', 'mod-1', 'user-2', 'ban', 'motivo sintético 2');
        const report = capacityReport(db.raw);
        assert.ok(report.bytes > 0);
        assert.equal(report.pages * report.pageSize, report.bytes);
        const byTable = Object.fromEntries(report.tables.map(t => [t.table, t.rows]));
        assert.equal(byTable.warns, 2);
        assert.equal(byTable.tickets, 2);
        assert.equal(byTable.stats_mod, 2);
        assert.equal(byTable.jobs, 0);
        assert.equal(report.totalRows, report.tables.reduce((sum, t) => sum + t.rows, 0));
        const rowsSeq = report.tables.map(t => t.rows);
        assert.deepEqual(rowsSeq, [...rowsSeq].sort((a, b) => b - a), 'tables sorted by row count desc');
        const serialized = JSON.stringify(report);
        assert.doesNotMatch(serialized, /motivo sintético/, 'report contains counts only, never content');
        assert.deepEqual(db.getCapacity(), report, 'store exposes the same report');
    } finally { db.raw.close(); }
});

test('data CLI report prints the capacity inventory as JSON', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'sionixbot-cap-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'cap.db');
    const db = createStore(file);
    db.addWarn('guild', 'user-1', 'mod-1', 'motivo sintético');
    db.raw.close();
    const out = execFileSync(process.execPath, [join(__dirname, '..', 'dist', 'data-cli.js'), 'report', file], { encoding: 'utf8' });
    const report = JSON.parse(out);
    assert.equal(report.tables.find(t => t.table === 'warns').rows, 1);
    assert.ok(report.bytes > 0);
});

test('studio operations diagnostics include capacity rows for the operator', () => {
    const db = createStore(':memory:');
    try {
        db.addWarn('guild', 'user-1', 'mod-1', 'motivo sintético');
        const { operations } = require('../dist/web/community');
        const result = operations(db, false, true);
        assert.ok(result.rows.some(r => r.metric.includes('linhas totais')));
        assert.ok(result.rows.some(r => r.metric.includes('warns')));
        assert.equal(operations(db, false, false), null, 'diagnostics remain operator/demo gated');
    } finally { db.raw.close(); }
});
