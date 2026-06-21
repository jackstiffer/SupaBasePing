// Unit tests for src/ping.ts.
//
// pingProject is tested with opts.fetchImpl injection — no global fetch needed.
// pingAll is tested with vi.stubGlobal('fetch', ...) since it uses the global
// fetch indirectly through pingProject's default. All fetch calls are stubs —
// nothing escapes to the network.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pingAll, pingProject, type ProjectConfig } from "../src/ping";

const PROJECT: ProjectConfig = {
	name: "InvoiceGenerator",
	url: "https://abcd.supabase.co",
	table: "invoices",
};
const KEY = "anon-key-xyz";

describe("pingProject", () => {
	it("returns ok:true with 200 status on 2xx response", async () => {
		const fetchImpl = vi.fn(async () => new Response("", { status: 200 }));
		const result = await pingProject(PROJECT, KEY, { fetchImpl: fetchImpl as unknown as typeof fetch });
		expect(result.ok).toBe(true);
		expect(result.status).toBe(200);
		expect(result.name).toBe("InvoiceGenerator");
		expect(typeof result.durationMs).toBe("number");
	});

	it("returns ok:false with HTTP reason on 4xx", async () => {
		const fetchImpl = vi.fn(async () => new Response("", { status: 401 }));
		const result = await pingProject(PROJECT, KEY, { fetchImpl: fetchImpl as unknown as typeof fetch });
		expect(result.ok).toBe(false);
		expect(result.status).toBe(401);
		expect(result.reason).toContain("HTTP 401");
	});

	it("returns ok:false with HTTP reason on 5xx", async () => {
		const fetchImpl = vi.fn(async () => new Response("", { status: 503 }));
		const result = await pingProject(PROJECT, KEY, { fetchImpl: fetchImpl as unknown as typeof fetch });
		expect(result.ok).toBe(false);
		expect(result.status).toBe(503);
		expect(result.reason).toContain("HTTP 503");
	});

	it("returns ok:false with reason on network error", async () => {
		const fetchImpl = vi.fn(async () => {
			throw new TypeError("fetch failed");
		});
		const result = await pingProject(PROJECT, KEY, { fetchImpl: fetchImpl as unknown as typeof fetch });
		expect(result.ok).toBe(false);
		expect(result.reason).toContain("fetch failed");
		expect(result.status).toBeUndefined();
	});

	it("returns ok:false with timeout reason when fetch exceeds timeoutMs", async () => {
		// fetchImpl resolves only when the abort signal fires; mimics a real
		// long-running fetch that gets aborted by the AbortController.
		const fetchImpl = vi.fn(
			(_url: string, init?: RequestInit) =>
				new Promise<Response>((_resolve, reject) => {
					const signal = init?.signal as AbortSignal | undefined;
					if (!signal) return; // never resolves — test would hang
					if (signal.aborted) {
						reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
						return;
					}
					signal.addEventListener("abort", () => {
						reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
					});
				}),
		);
		const result = await pingProject(PROJECT, KEY, {
			fetchImpl: fetchImpl as unknown as typeof fetch,
			timeoutMs: 20,
		});
		expect(result.ok).toBe(false);
		expect(result.reason).toContain("timeout");
	});

	it("sends apikey and Authorization Bearer headers", async () => {
		const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
			const headers = init?.headers as Record<string, string>;
			expect(headers.apikey).toBe(KEY);
			expect(headers.Authorization).toBe(`Bearer ${KEY}`);
			return new Response("", { status: 200 });
		});
		const result = await pingProject(PROJECT, KEY, { fetchImpl: fetchImpl as unknown as typeof fetch });
		expect(result.ok).toBe(true);
		expect(fetchImpl).toHaveBeenCalledTimes(1);
	});

	it("GETs the correct PostgREST URL", async () => {
		let capturedUrl = "";
		let capturedMethod = "";
		const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
			capturedUrl = url;
			capturedMethod = init?.method ?? "";
			return new Response("", { status: 200 });
		});
		await pingProject(PROJECT, KEY, { fetchImpl: fetchImpl as unknown as typeof fetch });
		expect(capturedUrl).toBe("https://abcd.supabase.co/rest/v1/invoices?select=*&limit=1");
		expect(capturedMethod).toBe("GET");
	});
});

describe("pingAll", () => {
	beforeEach(() => {
		// Suppress console.error noise from intentional failure-path tests.
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
	});

	it("pings every project in env.PROJECTS", async () => {
		const fetchMock = vi.fn(async () => new Response("", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const env = {
			PROJECTS: [
				{ name: "Foo", url: "https://foo.supabase.co", table: "t" },
				{ name: "Bar", url: "https://bar.supabase.co", table: "t" },
			],
			SUPABASE_ANON_KEY_FOO: "foo-key",
			SUPABASE_ANON_KEY_BAR: "bar-key",
		} as unknown as Env;

		const results = await pingAll(env);
		expect(results).toHaveLength(2);
		expect(results[0].ok).toBe(true);
		expect(results[1].ok).toBe(true);
		// 2 projects × 5 calls/run
		expect(fetchMock).toHaveBeenCalledTimes(10);
		expect(results[0].attempts).toBe(5);
		expect(results[0].succeeded).toBe(5);
	});

	it("reports missing-secret failure without calling fetch", async () => {
		const fetchMock = vi.fn(async () => new Response("", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const env = {
			PROJECTS: [
				{ name: "Foo", url: "https://foo.supabase.co", table: "t" },
				{ name: "Bar", url: "https://bar.supabase.co", table: "t" },
			],
			SUPABASE_ANON_KEY_FOO: "foo-key",
			// SUPABASE_ANON_KEY_BAR intentionally missing
		} as unknown as Env;

		const results = await pingAll(env);
		expect(results).toHaveLength(2);
		expect(results[0].ok).toBe(true);
		expect(results[1].ok).toBe(false);
		expect(results[1].reason).toContain("missing secret SUPABASE_ANON_KEY_");
		expect(results[1].reason).toContain("BAR");
		// Only Foo is pinged (5 calls); Bar short-circuits on missing secret
		expect(fetchMock).toHaveBeenCalledTimes(5);
	});

	it("isolates failures — one project failing does not block siblings", async () => {
		// Route by URL so the assertion is independent of call order/count:
		// Foo always succeeds, Bar always fails.
		const fetchMock = vi.fn(async (url: string) => {
			if (url.includes("bar.supabase.co")) throw new TypeError("network down");
			return new Response("", { status: 200 });
		});
		vi.stubGlobal("fetch", fetchMock);

		const env = {
			PROJECTS: [
				{ name: "Foo", url: "https://foo.supabase.co", table: "t" },
				{ name: "Bar", url: "https://bar.supabase.co", table: "t" },
			],
			SUPABASE_ANON_KEY_FOO: "foo-key",
			SUPABASE_ANON_KEY_BAR: "bar-key",
		} as unknown as Env;

		const results = await pingAll(env);
		expect(results).toHaveLength(2);
		// Both entries present regardless of which one failed first
		const byName = Object.fromEntries(results.map((r) => [r.name, r]));
		expect(byName.Foo.ok).toBe(true);
		expect(byName.Bar.ok).toBe(false);
		expect(byName.Bar.reason).toContain("network down");
	});

	it("calls console.error with project name and reason on failure", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const fetchMock = vi.fn(async () => new Response("", { status: 500 }));
		vi.stubGlobal("fetch", fetchMock);

		const env = {
			PROJECTS: [{ name: "Foo", url: "https://foo.supabase.co", table: "t" }],
			SUPABASE_ANON_KEY_FOO: "foo-key",
		} as unknown as Env;

		await pingAll(env);
		expect(errSpy).toHaveBeenCalled();
		// Combine all error-spy args into a single string and assert it carries
		// both the project name and the failure reason.
		const logged = errSpy.mock.calls.map((args) => args.join(" ")).join(" | ");
		expect(logged).toContain("Foo");
		expect(logged).toContain("HTTP 500");
	});

	it("calls console.error with project name and reason for missing-secret failures", async () => {
		const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
		const fetchMock = vi.fn(async () => new Response("", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const env = {
			PROJECTS: [{ name: "Foo", url: "https://foo.supabase.co", table: "t" }],
			// SUPABASE_ANON_KEY_FOO intentionally missing
		} as unknown as Env;

		await pingAll(env);
		const logged = errSpy.mock.calls.map((args) => args.join(" ")).join(" | ");
		expect(logged).toContain("Foo");
		expect(logged).toContain("missing secret");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("returns [] for empty env.PROJECTS", async () => {
		const fetchMock = vi.fn(async () => new Response("", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const env = { PROJECTS: [] } as unknown as Env;
		const results = await pingAll(env);
		expect(results).toEqual([]);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});
