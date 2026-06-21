// Handler-level tests for src/index.ts.
//
// Exercises the fetch + scheduled exports against a synthetic Env. The global
// fetch is stubbed via vi.stubGlobal so pingAll's transitive fetch calls never
// hit the network. ExecutionContext is faked as { waitUntil: vi.fn(p => p) }
// so we can await the work the scheduled handler enqueues.

import { afterEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

function buildEnv(projectNames: string[]): Env {
	const projects = projectNames.map((name) => ({
		name,
		url: `https://${name.toLowerCase()}.supabase.co`,
		table: "t",
	}));
	const env: Record<string, unknown> = { PROJECTS: projects };
	for (const name of projectNames) {
		env[`SUPABASE_ANON_KEY_${name.toUpperCase()}`] = `${name.toLowerCase()}-key`;
	}
	return env as unknown as Env;
}

describe("fetch handler", () => {
	it("returns 200 JSON with ok:true when all projects ping successfully", async () => {
		const fetchMock = vi.fn(async () => new Response("", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const env = buildEnv(["Foo"]);
		const ctx = { waitUntil: vi.fn() } as unknown as ExecutionContext;
		const response = await worker.fetch!(new Request("http://x/"), env, ctx);

		expect(response.status).toBe(200);
		expect(response.headers.get("content-type") ?? "").toContain("application/json");
		const body = (await response.json()) as {
			ok: boolean;
			total: number;
			failed: number;
			results: Array<{ ok: boolean; name: string }>;
		};
		expect(body.ok).toBe(true);
		expect(body.total).toBe(1);
		expect(body.failed).toBe(0);
		expect(body.results).toHaveLength(1);
		expect(body.results[0].name).toBe("Foo");
	});

	it("returns 200 JSON with ok:false when any project fails", async () => {
		// Route by URL: Foo succeeds, Bar fails — independent of call order/count.
		const fetchMock = vi.fn(async (url: string) => {
			return url.includes("bar.supabase.co")
				? new Response("", { status: 500 })
				: new Response("", { status: 200 });
		});
		vi.stubGlobal("fetch", fetchMock);
		// Silence the failure log
		vi.spyOn(console, "error").mockImplementation(() => {});

		const env = buildEnv(["Foo", "Bar"]);
		const ctx = { waitUntil: vi.fn() } as unknown as ExecutionContext;
		const response = await worker.fetch!(new Request("http://x/"), env, ctx);

		expect(response.status).toBe(200);
		const body = (await response.json()) as {
			ok: boolean;
			total: number;
			failed: number;
			results: Array<{ ok: boolean }>;
		};
		expect(body.ok).toBe(false);
		expect(body.total).toBe(2);
		expect(body.failed).toBe(1);
		expect(body.results).toHaveLength(2);
	});
});

describe("scheduled handler", () => {
	it("invokes pingAll and resolves via ctx.waitUntil", async () => {
		const fetchMock = vi.fn(async () => new Response("", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);

		const env = buildEnv(["Foo"]);
		const captured: Promise<unknown>[] = [];
		const ctx = {
			waitUntil: vi.fn((p: Promise<unknown>) => {
				captured.push(p);
			}),
		} as unknown as ExecutionContext;

		await worker.scheduled!({} as ScheduledEvent, env, ctx);
		expect(captured).toHaveLength(1);
		await captured[0];

		// 1 project × 5 calls/run
		expect(fetchMock).toHaveBeenCalledTimes(5);
	});

	it("logs summary line including ok/total counts", async () => {
		const fetchMock = vi.fn(async () => new Response("", { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		const env = buildEnv(["Foo", "Bar"]);
		const captured: Promise<unknown>[] = [];
		const ctx = {
			waitUntil: vi.fn((p: Promise<unknown>) => {
				captured.push(p);
			}),
		} as unknown as ExecutionContext;

		await worker.scheduled!({} as ScheduledEvent, env, ctx);
		await captured[0];

		const logged = logSpy.mock.calls.map((args) => args.join(" ")).join(" | ");
		// Implementation emits "[ping] scheduled run: 2/2 ok, 0 failed"
		expect(logged).toMatch(/2\/2 ok/);
	});
});
