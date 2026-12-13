---
name: sionixbot-qa
description: QA, simulation and audit workflow for SionixBot changes. Use when touching Discord commands/interactions, tickets, moderation, jobs, SQLite, Studio, or when validating INT scenarios — offline-first with synthetic adapters; real Discord execution only with explicit authorization, an exclusive test application and a disposable guild allowlist.
---

# SionixBot QA

## Non-negotiables

- Default mode is **offline/synthetic**. No real tokens, no production guilds,
  no real databases, no self-bots, no user tokens, no private endpoints.
- Never print secrets or personal data. Test evidence uses synthetic IDs only.
- Never grant Administrator to "fix" a permission failure; diagnose the
  specific missing permission/hierarchy instead.
- Remote mutations (command registration, creating guild resources, any
  authenticated call) require **explicit authorization**, an exclusive test
  application, a guild allowlist and bot-identity verification first.
- Cleanup may only touch resources provably created by the QA engine (tagged),
  and destructive cleanup needs its own authorization.

## Workflow

1. **Preflight** (`qa-engine/preflight.js`): assert offline/dry-run mode,
   allowlist format, test data dir under a temp/sandbox path, no production
   markers. Real mode without explicit authorization must refuse.
2. **Simulate** (`qa-engine/simulator.js`, `fixtures.js`): deterministic
   two-guild world, fake members/channels/interactions, controllable clock,
   latency and failure injection. Intents matter: without MessageContent the
   simulator delivers empty message content; without GuildMembers members are
   cache/fetch-only (no member event stream is modeled); interactions expire
   after 3 s unless deferred — enforced inside reply/deferReply/editReply.
3. **Classify** every INT scenario (`DISCORD_INTEGRATION_MATRIX.md`):
   synthetic-local, contract, real-automatable, real-with-human, or
   blocked/not-run. Never mark real scenarios PASS from mocks.
4. **Run** (`qa-engine/runner.js`): executes registered scenarios and
   records honest statuses — PASS / FAIL / SKIPPED / BLOCKED / NOT_RUN —
   with observed outcomes and evidence pointers.
5. **Report**: write machine-readable evidence JSON under `artifacts/`
   (local only) and update the repo reports (`QA_REPORT.md`,
   `SIMULATION_REPORT.md`, `DISCORD_AUTOMATION_REPORT.md`, traceability).

## Reference map (this repo)

- Product matrix: `COMMAND_MATRIX.md` · Integration matrix: `DISCORD_INTEGRATION_MATRIX.md`
- Test environment spec: `DISCORD_TEST_ENVIRONMENT.md` · Real-run plan: `DISCORD_INTEGRATION_PLAN.md`
- Engine code: `qa-engine/` · Engine tests: `test/qa-engine.test.js`
- Existing suites: `npm test` (node:test, synthetic), `npm run test:e2e` (Playwright demo)
- Coverage (no new deps): `NODE_V8_COVERAGE=<dir> npm test && node scripts/coverage-report.js <dir>`
- Benchmarks: `scripts/benchmark.js`, `scripts/benchmark-phase2.js`, `scripts/stability-phase4.js`

## Safety checks before any "real" step

- `scripts/qa-engine-run.js` calls `evaluatePreflight(env)` first and refuses
  (exit 2) when unauthorized; `assertRealModeAuthorized` checks mode +
  explicit authorization + allowlist + app-id presence/format.
  App-id *matching* itself is `assertBotIdentity(clientAppId, env)` — strict
  string equality against a live client's `application.id`.
- Bot identity: `client.application.id` equals the test `DISCORD_APPLICATION_ID`.
- Guild allowlist contains exactly the disposable guild IDs; anything else is refused.
- Cleanup plan is dry-run first and lists only QA-tagged resources.
