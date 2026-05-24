# Phase 1: End-to-end multi-project ping - Context

**Gathered:** 2026-05-24
**Status:** Ready for planning

<domain>
## Phase Boundary

Worker pings every configured Supabase project via both the scheduled handler and a manual fetch handler, running locally with real config. Scope: code + config shape + local validation via `wrangler dev`. Deployment and README docs are Phase 2.

</domain>

<decisions>
## Implementation Decisions

### Config Shape
- Multi-project list lives in `wrangler.jsonc` under `vars.PROJECTS` as a JSON array of `{name, url, table}` objects
- Anon keys are per-project secrets named `SUPABASE_ANON_KEY_<NAME_UPPERCASE>` (e.g. `SUPABASE_ANON_KEY_INVOICEGENERATOR`)
- Runtime lookup: `env[\`SUPABASE_ANON_KEY_${project.name.toUpperCase()}\`]`
- Table to query is configured per-project in the `vars` entry (`table` field); no hardcoded default

### Ping Mechanics
- Each ping is `GET {url}/rest/v1/{table}?select=*&limit=1` with headers `apikey: <anon>` and `Authorization: Bearer <anon>`
- Success = HTTP 2xx; response body is ignored
- 10-second per-ping timeout via `AbortController`
- Projects pinged in parallel via `Promise.allSettled` so one failure does not abort siblings (CORE-05)
- On non-2xx / network error / timeout: `console.error` with project name + reason; loop continues

### Code Structure
- Plain Cloudflare Workers handlers (no Hono) — one cron schedule + one fetch endpoint, no routing
- File layout: `src/index.ts` (scheduled + fetch handlers) and `src/ping.ts` (ping logic + types)
- TypeScript with `@cloudflare/workers-types`
- Tests: vitest with `@cloudflare/vitest-pool-workers`, mocked fetch — matches CF-ExternalService

### Claude's Discretion
- Exact TypeScript interface shapes for `ProjectConfig`, `PingResult`
- Log message wording (project name + reason is required; rest is at discretion)
- Whether fetch handler returns JSON summary or plain text (REQUIREMENTS does not specify; JSON preferred)

</decisions>

<code_context>
## Existing Code Insights

### Reference Repo: /Users/work/Projects/CF-ExternalService
- `wrangler.jsonc` uses `compatibility_date`, `compatibility_flags: ["nodejs_compat"]`, `triggers.crons: ["0 0 * * *"]`
- Uses Hono (not adopted here — single-endpoint Worker doesn't need it)
- Vitest with `@cloudflare/vitest-pool-workers` is the established test pattern
- Wrangler v4, TypeScript 5.9

### Reusable Assets
- None directly — this is a new repo. Patterns are borrowed from CF-ExternalService.

### Integration Points
- Cloudflare Workers runtime: `scheduled` and `fetch` exports on default export
- Secrets accessed via `env` parameter at runtime
- `vars.PROJECTS` accessed via `env.PROJECTS` (typed as the project list)

</code_context>

<specifics>
## Specific Ideas

- Mirror CF-ExternalService's `wrangler.jsonc` shape (PROJECT.md key decision)
- Daily cron expression: `"0 0 * * *"` (midnight UTC) — same as reference
- Initial project entry: `InvoiceGenerator` (PROJECT.md initial use case)

</specifics>

<deferred>
## Deferred Ideas

- Notifications on failure (Discord/Slack/email) — v2
- Per-project last-ping-status surfaced via KV/D1 — v2
- Retry/backoff — daily cadence is the retry
- Configurable auth-health-check vs table-query ping form — v2

</deferred>
