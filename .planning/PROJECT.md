# CF-SupabasePing

## What This Is

A Cloudflare Worker that runs on a daily cron schedule and pings one or more Supabase projects to keep them active. Supabase pauses free-tier projects after ~7 days of inactivity; this worker prevents that by issuing a lightweight REST query to each configured project every day.

Designed to support multiple Supabase projects from a single Worker. Adding a new project should be config-only: edit `wrangler.jsonc` vars, add the project's anon key as a secret, redeploy.

Initial use case: keep the InvoiceGenerator project's Supabase instance from being paused. Future use cases are other personal/side projects on Supabase free tier.

## Core Value

The ONE thing that must work: **a daily cron successfully pings every configured Supabase project, so none of them get paused for inactivity.**

If pings fail, we know about it via Cloudflare logs (no separate alerting in v1).

## Context

- **Owner:** Jack (solo)
- **Reference repo:** `/Users/work/Projects/CF-ExternalService` — same wrangler.jsonc shape, same cron-trigger pattern (`triggers.crons`)
- **Deployment:** Cloudflare Workers via `wrangler deploy`
- **Why now:** InvoiceGenerator's Supabase project keeps getting auto-paused, breaking the app until manually unpaused.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Worker runs on a daily cron trigger
- [ ] Worker pings each configured Supabase project via a PostgREST query
- [ ] Worker supports N Supabase projects via config
- [ ] Adding a new project is config-only (no code changes)
- [ ] Ping failures are logged (console.error → wrangler tail / CF dashboard)
- [ ] Worker deploys cleanly with `wrangler deploy`
- [ ] Manual trigger path exists for testing (HTTP fetch handler that runs the same ping logic)

### Out of Scope

- Notifications on failure (Discord/Slack/email) — log-only for v1, keep it simple
- Dashboard / status UI — wrangler tail and CF logs are enough
- Retry/backoff logic — single attempt per project per day is fine; next day's run is the retry
- KV/D1/R2 bindings — pure config + fetch, no storage needed
- Multi-region/placement tuning — default placement is fine

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Ping via PostgREST table query | Simplest "real" db touch; uses anon key the project already has | — Pending |
| Config in wrangler.jsonc vars + secrets | No extra runtime (no KV); add-project flow is well-defined | — Pending |
| Log-only failure handling | User explicitly wants simple; CF logs suffice for a personal cron | — Pending |
| Mirror CF-ExternalService wrangler shape | Already-working reference repo on same account | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd:complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-05-24 after initialization*
