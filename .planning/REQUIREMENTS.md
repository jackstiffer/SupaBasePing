# Requirements

## v1 Requirements

### Worker Core

- [ ] **CORE-01**: Worker runs on a daily cron schedule (configurable cron expression in `wrangler.jsonc`)
- [ ] **CORE-02**: Worker exposes a `scheduled` handler that iterates configured Supabase projects and pings each one
- [ ] **CORE-03**: Worker exposes a `fetch` handler that runs the same ping logic on demand (for manual testing via the workers.dev URL)
- [ ] **CORE-04**: A single ping is a PostgREST GET against a configured table using the project's anon key, expecting a 2xx response
- [ ] **CORE-05**: Ping failures (non-2xx, network error, timeout) are logged via `console.error` with the project name and reason; one project's failure does not abort the others

### Multi-Project Config

- [ ] **CONF-01**: Worker reads the list of Supabase projects from `wrangler.jsonc` `vars` (project name + URL + table to query)
- [ ] **CONF-02**: Each project's anon key is read from a per-project secret (e.g. `SUPABASE_ANON_KEY_<NAME>`) so secrets stay out of source
- [ ] **CONF-03**: Adding a new project requires only: append entry to `vars`, set the new anon-key secret, redeploy — no source-code changes

### Deployment

- [ ] **DEP-01**: `wrangler deploy` ships the worker with the cron trigger registered
- [ ] **DEP-02**: `wrangler.jsonc` mirrors the structure used in `CF-ExternalService` (same compatibility_date pattern, `triggers.crons`, secret-management conventions)
- [ ] **DEP-03**: README documents the add-a-project flow (one short section)

## v2 Requirements

- Notifications on failure (Discord/Slack/email webhook)
- Per-project last-ping-status surfaced somewhere observable (KV or a small status endpoint)
- Configurable per-project ping endpoint (auth health vs table query)

## Out of Scope

- Notifications on failure in v1 — log-only is sufficient for a personal cron; CF dashboard shows execution history
- Dashboard or status UI — wrangler tail and CF logs are enough
- Retry/backoff logic — daily cadence makes the next run the de-facto retry
- KV/D1/R2 bindings — pure stateless fetch worker
- Multi-region / smart placement tuning — defaults are fine for outbound HTTPS

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| CORE-01 | Phase 1 | Pending |
| CORE-02 | Phase 1 | Pending |
| CORE-03 | Phase 1 | Pending |
| CORE-04 | Phase 1 | Pending |
| CORE-05 | Phase 1 | Pending |
| CONF-01 | Phase 1 | Pending |
| CONF-02 | Phase 1 | Pending |
| CONF-03 | Phase 1 | Pending |
| DEP-01 | Phase 2 | Pending |
| DEP-02 | Phase 1 | Pending |
| DEP-03 | Phase 2 | Pending |
