'use strict';

// Relógio virtual determinístico: tempo só avança quando o teste pede.
class FakeClock {
    constructor(start = 1_700_000_000_000) {
        this.current = start;
        this.timers = [];
        this.seq = 0;
    }

    now() {
        return this.current;
    }

    setTimeout(fn, ms = 0) {
        const timer = { at: this.current + Math.max(0, ms), seq: this.seq++, fn };
        this.timers.push(timer);
        return timer;
    }

    clearTimeout(timer) {
        this.timers = this.timers.filter(t => t !== timer);
    }

    advance(ms) {
        const target = this.current + ms;
        for (;;) {
            const due = this.timers
                .filter(t => t.at <= target)
                .sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
            if (!due) break;
            this.timers = this.timers.filter(t => t !== due);
            this.current = due.at;
            due.fn();
        }
        this.current = target;
        return this.current;
    }

    pending() {
        return this.timers.length;
    }
}

module.exports = { FakeClock };
