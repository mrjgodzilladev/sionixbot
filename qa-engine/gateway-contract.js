'use strict';

// Adaptador de contrato do Gateway (NÃO é o transporte real do discord.js):
// máquina de estados hello→identify→ready→heartbeat/ack→resume exercitada
// por frames em processo, com relógio virtual. Evidência = teste do adaptador.
class GatewaySessionSim {
    constructor({ clock, heartbeatIntervalMs = 45_000, jitter = 0, maxMissedAcks = 2 } = {}) {
        if (!clock) throw new Error('GatewaySessionSim exige um FakeClock');
        this.clock = clock;
        this.heartbeatIntervalMs = heartbeatIntervalMs;
        this.jitter = jitter;
        this.maxMissedAcks = maxMissedAcks;
        this.seq = null;
        this.sessionId = null;
        this.resumeUrl = null;
        this.sent = [];
        this.droppedDuplicates = 0;
        this.awaitingAck = false;
        this.missedAcks = 0;
        this.state = 'awaiting-hello';
        this.dispatched = [];
        this._timer = null;
    }

    connect() {
        this.state = 'awaiting-hello';
        return this;
    }

    receive(frame) {
        if (!frame || typeof frame.op !== 'number') throw new Error('frame inválido (op ausente)');
        switch (frame.op) {
            case 10: { // Hello
                this.heartbeatIntervalMs = frame.d?.heartbeat_interval ?? this.heartbeatIntervalMs;
                this.state = 'heartbeating';
                this._scheduleHeartbeat(this.heartbeatIntervalMs * this.jitter);
                break;
            }
            case 0: { // Dispatch
                if (typeof frame.s === 'number') {
                    if (this.seq !== null && frame.s <= this.seq) {
                        this.droppedDuplicates++;
                        break;
                    }
                    this.seq = frame.s;
                }
                this.dispatched.push(frame);
                if (frame.t === 'READY') {
                    this.sessionId = frame.d?.session_id || null;
                    this.resumeUrl = frame.d?.resume_gateway_url || null;
                    this.state = 'ready';
                }
                break;
            }
            case 1: // Heartbeat request → responde já
                this._sendHeartbeat();
                break;
            case 7: // Reconnect → resume
                this.state = 'resuming';
                this._send({ op: 6, d: { token: 'qa-contract', session_id: this.sessionId, seq: this.seq } });
                break;
            case 9: // Invalid session: d=true resumable, d=false re-identify
                this.state = frame.d === true ? 'resuming' : 'awaiting-identify';
                if (frame.d === true) {
                    this._send({ op: 6, d: { token: 'qa-contract', session_id: this.sessionId, seq: this.seq } });
                }
                break;
            case 11: // Heartbeat ACK
                this.awaitingAck = false;
                this.missedAcks = 0;
                break;
            default:
                break;
        }
        return this.state;
    }

    identify(intents) {
        this._send({ op: 2, d: { token: 'qa-contract', intents, properties: { os: 'linux', browser: 'qa-contract', device: 'qa-contract' } } });
        if (this.state === 'heartbeating') this.state = 'identifying';
        return this;
    }

    disconnect() {
        if (this._timer) this.clock.clearTimeout(this._timer);
        this._timer = null;
        this.state = 'disconnected';
    }

    _send(frame) {
        this.sent.push(frame);
        return frame;
    }

    _scheduleHeartbeat(delay) {
        if (this._timer) this.clock.clearTimeout(this._timer);
        this._timer = this.clock.setTimeout(() => this._heartbeatDue(), delay);
    }

    _heartbeatDue() {
        if (this.state === 'disconnected') return;
        if (this.awaitingAck) {
            this.missedAcks++;
            if (this.missedAcks >= this.maxMissedAcks) {
                this.state = 'zombie-disconnected';
                this.dispatched.push({ op: -1, t: 'CONNECTION_ZOMBIE', d: { missedAcks: this.missedAcks } });
                return;
            }
        }
        this._sendHeartbeat();
        this._scheduleHeartbeat(this.heartbeatIntervalMs);
    }

    _sendHeartbeat() {
        this._send({ op: 1, d: this.seq });
        this.awaitingAck = true;
    }
}

module.exports = { GatewaySessionSim };
