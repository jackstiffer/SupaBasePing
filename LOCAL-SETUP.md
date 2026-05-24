# Local Setup

How to run CF-SupabasePing locally and verify it pings every configured Supabase project.

## Prerequisites

- Node 22+, npm
- A Supabase project URL + anon key + table you want to keep alive

## One-time setup

```bash
npm install
cp .dev.vars.example .dev.vars
```

Fill `.dev.vars` with one `SUPABASE_ANON_KEY_<NAME>` line per project listed in `wrangler.jsonc`. `<NAME>` is the project's `name` field upper-cased.

## Run

```bash
npm test                 # vitest run — 17 tests, all green
npx wrangler dev         # boots local Worker on http://localhost:8787
```

Hit the manual fetch handler:

```bash
curl -s http://localhost:8787/ | python3 -m json.tool
```

Expected: `{ ok: true, total: N, failed: 0, results: [...] }` with one entry per configured project. Each entry has `status: 200` on success.

Trigger the scheduled handler locally:

```bash
curl "http://localhost:8787/__scheduled?cron=0+0+*+*+*"
```

Same JSON shape — proves both handlers share `pingAll()`.

## Add a project

1. Append to `vars.PROJECTS` in `wrangler.jsonc`:
   ```jsonc
   { "name": "MyProject", "url": "https://<ref>.supabase.co", "table": "<any_table>" }
   ```
2. Add the secret line to `.dev.vars` (or for production: `npx wrangler secret put SUPABASE_ANON_KEY_MYPROJECT`):
   ```
   SUPABASE_ANON_KEY_MYPROJECT=<the project's anon key>
   ```
3. Restart `wrangler dev` (it caches secrets at startup).
4. Re-hit `/` — the new project appears in the results.

No source changes required.

## Failure isolation

If one project's ping fails (bad table, missing key, network error), the other projects still get pinged. Failures appear in the response as `{ ok: false, name, reason }` and are logged via `console.error`.
