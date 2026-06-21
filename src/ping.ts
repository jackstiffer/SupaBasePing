// Core ping logic for CF-SupabasePing.
//
// Issues a lightweight PostgREST GET against each configured Supabase project
// to keep free-tier projects from being paused for inactivity.
//
// All failure modes (non-2xx, network error, timeout) resolve to a PingResult
// with ok=false — pingProject and pingAll never throw.

export interface ProjectConfig {
	name: string; // e.g. "InvoiceGenerator" — used to derive the secret key name
	url: string; // e.g. "https://abcd.supabase.co"
	table: string; // table to GET against (e.g. "invoices")
}

export interface PingResult {
	name: string;
	ok: boolean; // true only when every attempt this run returned 2xx
	status?: number; // HTTP status (first failing attempt when !ok)
	reason?: string; // failure reason when !ok
	attempts?: number; // pings fired this run (CALLS_PER_RUN; 0 if secret missing)
	succeeded?: number; // how many of those returned 2xx
	durationMs: number; // summed across all attempts
}

// ponytail: 5 calls per project per run to generate activity, not just 1
// keep-alive ping. Bump this if you want more calls/run.
const CALLS_PER_RUN = 5;

/**
 * Ping a single Supabase project via PostgREST.
 *
 * GET {url}/rest/v1/{table}?select=*&limit=1
 * Headers: apikey + Authorization: Bearer <anonKey>
 *
 * Never throws. All failure modes return { ok: false, ... }.
 */
export async function pingProject(
	project: ProjectConfig,
	anonKey: string,
	opts?: { timeoutMs?: number; fetchImpl?: typeof fetch }
): Promise<PingResult> {
	const startTime = Date.now();
	const timeoutMs = opts?.timeoutMs ?? 10_000;
	const fetchImpl = opts?.fetchImpl ?? fetch;

	const url = `${project.url}/rest/v1/${project.table}?select=*&limit=1`;

	const controller = new AbortController();
	const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

	try {
		const response = await fetchImpl(url, {
			method: "GET",
			headers: {
				apikey: anonKey,
				Authorization: `Bearer ${anonKey}`,
			},
			signal: controller.signal,
		});

		const durationMs = Date.now() - startTime;

		if (response.ok) {
			return {
				ok: true,
				name: project.name,
				status: response.status,
				durationMs,
			};
		}

		return {
			ok: false,
			name: project.name,
			status: response.status,
			reason: `HTTP ${response.status}`,
			durationMs,
		};
	} catch (err: unknown) {
		const durationMs = Date.now() - startTime;
		const error = err as { name?: string; message?: string };

		let reason: string;
		if (error?.name === "AbortError") {
			reason = `timeout after ${timeoutMs}ms`;
		} else {
			reason = error?.message ?? String(err);
		}

		return {
			ok: false,
			name: project.name,
			reason,
			durationMs,
		};
	} finally {
		clearTimeout(timeoutId);
	}
}

/**
 * Fire CALLS_PER_RUN pings at one project and aggregate them into a single
 * PingResult. ok=true only if every attempt returned 2xx; on any failure the
 * status/reason come from the first failing attempt. A missing secret resolves
 * to a failure WITHOUT calling fetch.
 *
 * Never throws (pingProject never throws).
 */
async function pingProjectRepeated(project: ProjectConfig, env: Env): Promise<PingResult> {
	const secretKey = `SUPABASE_ANON_KEY_${project.name.toUpperCase()}` as const;
	const anonKey = (env as unknown as Record<string, string | undefined>)[secretKey];

	if (!anonKey) {
		return { ok: false, name: project.name, reason: `missing secret ${secretKey}`, attempts: 0, succeeded: 0, durationMs: 0 };
	}

	const attempts = await Promise.all(
		Array.from({ length: CALLS_PER_RUN }, () => pingProject(project, anonKey))
	);

	const succeeded = attempts.filter((a) => a.ok).length;
	const durationMs = attempts.reduce((sum, a) => sum + a.durationMs, 0);
	const firstFail = attempts.find((a) => !a.ok);

	return {
		ok: succeeded === attempts.length,
		name: project.name,
		status: firstFail?.status ?? attempts[0].status,
		reason: firstFail?.reason,
		attempts: attempts.length,
		succeeded,
		durationMs,
	};
}

/**
 * Multi-project orchestrator.
 *
 * Reads env.PROJECTS and pings every project in parallel; each project gets
 * CALLS_PER_RUN pings (see pingProjectRepeated). One project failing does not
 * block siblings. Logs every failure via console.error. Returns one aggregated
 * result per project, in project order.
 */
export async function pingAll(env: Env): Promise<PingResult[]> {
	const projects = env.PROJECTS;
	if (!Array.isArray(projects) || projects.length === 0) {
		return [];
	}

	const results = await Promise.all(projects.map((project) => pingProjectRepeated(project, env)));

	for (const result of results) {
		if (!result.ok) {
			const reason = result.reason ?? (result.status !== undefined ? `HTTP ${result.status}` : "unknown");
			console.error(`[ping] ${result.name} failed: ${reason} (${result.succeeded ?? 0}/${result.attempts ?? 0} ok)`);
		}
	}

	return results;
}
