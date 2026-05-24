# Roadmap

**Project:** CF-SupabasePing
**Granularity:** coarse
**Mode:** mvp
**Created:** 2026-05-24

## Core Value

A daily cron successfully pings every configured Supabase project so none get paused for inactivity.

## Phases

- [ ] **Phase 1: End-to-end multi-project ping** — Scheduled + manual handlers ping every configured Supabase project from local dev
- [ ] **Phase 2: Deploy and document** — Worker ships via `wrangler deploy` on a daily cron, README explains the add-a-project flow

## Phase Details

### Phase 1: End-to-end multi-project ping
**Goal:** Worker pings every configured Supabase project via both the scheduled handler and a manual fetch handler, running locally with real config
**Mode:** mvp
**Depends on:** Nothing (first phase)
**Requirements:** CORE-01, CORE-02, CORE-03, CORE-04, CORE-05, CONF-01, CONF-02, CONF-03, DEP-02
**Success Criteria** (what must be TRUE):
  1. `wrangler.jsonc` mirrors the CF-ExternalService shape (compatibility_date, `triggers.crons` with a daily cron, `vars` listing one or more Supabase projects with name + URL + table)
  2. Each project's anon key is loaded from a per-project secret (e.g. `SUPABASE_ANON_KEY_INVOICEGENERATOR`) — no keys in source
  3. Hitting the local `wrangler dev` URL triggers a fetch handler that iterates all configured projects and issues a PostgREST GET; successful pings return 2xx and the response confirms every project pinged
  4. A failing project (bad table, invalid key, simulated) is logged via `console.error` with project name + reason, and the other projects still get pinged in the same run
  5. Adding a new project in `vars` + setting its secret is sufficient to include it in the next ping run — no source changes required
**Plans:** TBD

### Phase 2: Deploy and document
**Goal:** Worker is live on Cloudflare with the daily cron registered, and the add-a-project flow is documented
**Mode:** mvp
**Depends on:** Phase 1
**Requirements:** DEP-01, DEP-03
**Success Criteria** (what must be TRUE):
  1. `wrangler deploy` succeeds and the Cloudflare dashboard shows the worker with the daily cron trigger registered
  2. The first scheduled execution (or a manually triggered scheduled run via `wrangler dev --test-scheduled`) shows successful 2xx pings for every configured project in `wrangler tail`
  3. The deployed workers.dev fetch URL responds with a per-project ping summary when hit manually
  4. README contains a short "Add a project" section listing the exact steps: append to `vars`, run `wrangler secret put SUPABASE_ANON_KEY_<NAME>`, redeploy
**Plans:** TBD

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. End-to-end multi-project ping | 0/? | Not started | - |
| 2. Deploy and document | 0/? | Not started | - |
