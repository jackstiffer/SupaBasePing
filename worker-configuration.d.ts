// Env shape for the CF-SupabasePing Worker.
//
// - PROJECTS: parsed from wrangler.jsonc vars.PROJECTS (a JSON array of project configs).
// - SUPABASE_ANON_KEY_<NAME>: per-project anon keys provided as secrets.
//   Lookup at runtime: env[`SUPABASE_ANON_KEY_${project.name.toUpperCase()}`]

export interface ProjectConfig {
	name: string;
	url: string;
	table: string;
}

interface Env {
	PROJECTS: ProjectConfig[];
	// Per-project anon-key secrets, indexed by SUPABASE_ANON_KEY_<NAME_UPPERCASE>.
	[key: `SUPABASE_ANON_KEY_${string}`]: string;
}
