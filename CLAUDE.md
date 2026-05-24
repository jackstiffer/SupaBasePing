<!-- GSD:project-start source:PROJECT.md -->
## Project

**CF-SupabasePing**

A Cloudflare Worker that runs on a daily cron schedule and pings one or more Supabase projects to keep them active. Supabase pauses free-tier projects after ~7 days of inactivity; this worker prevents that by issuing a lightweight REST query to each configured project every day.

Designed to support multiple Supabase projects from a single Worker. Adding a new project should be config-only: edit `wrangler.jsonc` vars, add the project's anon key as a secret, redeploy.

Initial use case: keep the InvoiceGenerator project's Supabase instance from being paused. Future use cases are other personal/side projects on Supabase free tier.

**Core Value:** The ONE thing that must work: **a daily cron successfully pings every configured Supabase project, so none of them get paused for inactivity.**

If pings fail, we know about it via Cloudflare logs (no separate alerting in v1).
<!-- GSD:project-end -->

<!-- GSD:stack-start source:STACK.md -->
## Technology Stack

Technology stack not yet documented. Will populate after codebase mapping or first phase.
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

Conventions not yet established. Will populate as patterns emerge during development.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, `.github/skills/`, or `.codex/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
