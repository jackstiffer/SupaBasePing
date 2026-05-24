// Worker entrypoint for CF-SupabasePing.
//
// Both handlers delegate to pingAll(env) so the manual fetch endpoint exactly
// reproduces what the daily cron does. All ping logic lives in ./ping.

import { pingAll, type PingResult } from "./ping";

export default {
	async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
		// Wrap the work in a promise that pingAll + the summary log both live inside,
		// then hand it to waitUntil so the runtime keeps the isolate alive until the
		// log line is emitted (not just until pingAll resolves).
		const runner = async (): Promise<void> => {
			const results: PingResult[] = await pingAll(env);
			const total = results.length;
			const okCount = results.filter((r) => r.ok).length;
			const failed = total - okCount;
			console.log(`[ping] scheduled run: ${okCount}/${total} ok, ${failed} failed`);
		};
		ctx.waitUntil(runner());
	},

	async fetch(_request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
		const results = await pingAll(env);
		const total = results.length;
		const failed = results.filter((r) => !r.ok).length;
		const body = {
			ok: failed === 0,
			total,
			failed,
			results,
		};
		return new Response(JSON.stringify(body, null, 2), {
			status: 200,
			headers: { "content-type": "application/json; charset=utf-8" },
		});
	},
} satisfies ExportedHandler<Env>;
