# CF-SupabasePing

A [Cloudflare Worker](https://developers.cloudflare.com/workers/) that pings one or more Supabase projects on a daily cron, so free-tier projects don't get auto-paused after ~7 days of inactivity.

- **One worker, many projects** — adding a project is config-only, no code changes.
- **Daily cron + manual endpoint** — runs automatically, or hit the URL to ping on demand.
- **Failure isolation** — one broken project doesn't stop the others; failures are logged.

Free to run: a daily cron and a handful of HTTP requests sit comfortably inside Cloudflare's Workers free tier.

---

## How it works

For each project in your config, the worker issues a lightweight read:

```
GET {url}/rest/v1/{table}?select=*&limit=1
  apikey: <anon key>
  Authorization: Bearer <anon key>
```

Any 2xx response counts as a successful ping (including the empty array PostgREST returns when [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) blocks all rows — the request still hit the database, which is all that matters for keeping it active). All projects are pinged in parallel; non-2xx, network errors, a 10s timeout, or a missing secret are logged via `console.error` without affecting the others.

---

## What you'll need from Supabase

For **each** project you want to keep alive, grab these from the Supabase dashboard:

| Value | Where to find it | Example |
|-------|------------------|---------|
| **Project URL** | Settings → Data API → Project URL | `https://abcdefgh.supabase.co` |
| **anon public key** | Settings → API Keys → `anon` `public` | `eyJhbGciOi...` (a long JWT) |
| **A readable table** | Any existing table name (e.g. `profiles`) | `profiles` |

> The **anon key is safe to use here** — it's the same public key your frontend ships with, and it's gated by your Row Level Security policies. We still store it as a Cloudflare *secret* (never in the repo) as a best practice. Make sure RLS is enabled on your tables.

---

## Quick start (deploy to Cloudflare)

**Prerequisites:** [Node 22+](https://nodejs.org), a [Cloudflare account](https://dash.cloudflare.com/sign-up), and the values above.

### 1. Clone and install

```bash
git clone https://github.com/jackstiffer/SupaBasePing.git
cd SupaBasePing
npm install
```

### 2. Authenticate wrangler with Cloudflare

```bash
npx wrangler login
```

This opens a browser to authorize the Cloudflare CLI.

### 3. Configure your project(s)

Edit `wrangler.jsonc` and set the `PROJECTS` array. Each entry needs a `name`, `url`, and `table`:

```jsonc
"vars": {
  "PROJECTS": [
    {
      "name": "InvoiceGenerator",
      "url": "https://abcdefgh.supabase.co",
      "table": "profiles"
    }
  ]
}
```

> `name` is your own label and also drives the secret name in the next step. Use letters/numbers only (it gets upper-cased into an env var).

### 4. Add the anon key as a secret

The secret name is **`SUPABASE_ANON_KEY_` + the project `name` upper-cased**:

```bash
npx wrangler secret put SUPABASE_ANON_KEY_INVOICEGENERATOR
# paste the anon key when prompted
```

### 5. Deploy

```bash
npx wrangler deploy
```

This registers the worker, your `PROJECTS` config, and the daily cron (`0 0 * * *` — midnight UTC) defined in `wrangler.jsonc`. You'll see the deployed URL in the output, and the cron under **Workers → your worker → Settings → Triggers → Cron** in the dashboard.

---

## Verify it works

Hit the public URL once to ping every project immediately:

```bash
curl -s https://cf-supabaseping.<your-subdomain>.workers.dev/ | python3 -m json.tool
```

Expected response:

```json
{
  "ok": true,
  "total": 1,
  "failed": 0,
  "results": [
    { "ok": true, "name": "InvoiceGenerator", "status": 200, "durationMs": 123 }
  ]
}
```

If `failed` is `0`, you're done — the daily cron will now keep your projects alive automatically.

**Watch a scheduled run** (or trigger one from the dashboard → Triggers → "Trigger Cron"):

```bash
npx wrangler tail
```

This streams live logs, including a summary line per cron run and any `console.error` from failed pings.

---

## Adding another project later

No code changes — three steps and a redeploy:

1. **Append** an entry to `vars.PROJECTS` in `wrangler.jsonc`:
   ```jsonc
   { "name": "MyProject", "url": "https://<ref>.supabase.co", "table": "<any_readable_table>" }
   ```
2. **Add the secret** (name = `SUPABASE_ANON_KEY_` + name upper-cased):
   ```bash
   npx wrangler secret put SUPABASE_ANON_KEY_MYPROJECT
   ```
3. **Redeploy:**
   ```bash
   npx wrangler deploy
   ```

The next cron run pings the new project too.

---

## Local development

Run the worker on your machine before deploying. See **[`LOCAL-SETUP.md`](./LOCAL-SETUP.md)** for the full guide — the short version:

```bash
cp .dev.vars.example .dev.vars   # then fill in your anon key(s)
npm test                         # run the test suite
npm run dev                      # boots on http://localhost:8787
curl -s http://localhost:8787/ | python3 -m json.tool
```

`.dev.vars` holds your local secrets and is gitignored — it is never committed.

---

## Troubleshooting

| Symptom | Likely cause |
|---------|--------------|
| `"reason": "missing secret SUPABASE_ANON_KEY_X"` | Secret name doesn't match the upper-cased project `name`. Re-run `wrangler secret put` with the exact name. |
| `"status": 401` / `403` | Wrong anon key, or the key doesn't have access to the table under RLS. |
| `"status": 404` | The `table` doesn't exist or isn't exposed via the Data API. |
| `"reason": "timeout"` | The Supabase project is paused/unreachable. Resume it once in the dashboard, then the daily ping keeps it up. |
| Public URL returns nothing | `workers_dev` may be disabled, or you're using a custom route. Use `wrangler tail` to confirm the worker is running. |

## Configuration reference

| File | Purpose |
|------|---------|
| `wrangler.jsonc` | Project list (`vars.PROJECTS`), cron schedule, worker name. The only file you edit to add projects. |
| `.dev.vars` | Local-only anon keys for `wrangler dev` (gitignored). |
| Cloudflare secrets | Production anon keys, set via `wrangler secret put`. |

## License

MIT
