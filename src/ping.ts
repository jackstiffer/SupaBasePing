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
	ok: boolean;
	status?: number; // HTTP status when a response was received
	reason?: string; // failure reason when !ok
	durationMs: number;
}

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
 * Multi-project orchestrator.
 *
 * Reads env.PROJECTS and, for each project, looks up its anon key via
 * env[`SUPABASE_ANON_KEY_${name.toUpperCase()}`]. Pings every project in
 * parallel via Promise.allSettled — one failure does not block siblings.
 * A missing secret resolves to a failure PingResult WITHOUT calling fetch.
 *
 * Logs every failure via console.error. Returns results in project order.
 */
export async function pingAll(env: Env): Promise<PingResult[]> {
	const projects = env.PROJECTS;
	if (!Array.isArray(projects) || projects.length === 0) {
		return [];
	}

	const promises: Promise<PingResult>[] = projects.map((project) => {
		const secretKey = `SUPABASE_ANON_KEY_${project.name.toUpperCase()}` as const;
		const anonKey = (env as unknown as Record<string, string | undefined>)[secretKey];

		if (!anonKey) {
			return Promise.resolve<PingResult>({
				ok: false,
				name: project.name,
				reason: `missing secret ${secretKey}`,
				durationMs: 0,
			});
		}

		return pingProject(project, anonKey);
	});

	const settled = await Promise.allSettled(promises);

	const results: PingResult[] = settled.map((entry, idx) => {
		if (entry.status === "fulfilled") {
			return entry.value;
		}
		// Defensive fallback — pingProject never rejects, but if it ever does
		// we still want a PingResult shape rather than a thrown error.
		const project = projects[idx];
		const reason =
			(entry.reason as { message?: string } | undefined)?.message ?? String(entry.reason);
		return {
			ok: false,
			name: project.name,
			reason,
			durationMs: 0,
		};
	});

	for (const result of results) {
		if (!result.ok) {
			const reason = result.reason ?? (result.status !== undefined ? `HTTP ${result.status}` : "unknown");
			console.error(`[ping] ${result.name} failed: ${reason}`);
		}
	}

	return results;
}
