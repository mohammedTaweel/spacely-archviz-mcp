/**
 * Secrets are not part of the `wrangler types` output, so they are declared
 * here and merged into the generated global `Env` interface
 * (worker-configuration.d.ts).
 *
 * - SPACELY_API_KEY: set with `wrangler secret put SPACELY_API_KEY` (required at runtime)
 * - AUTH_TOKEN: optional shared secret; when set, requests to /mcp and /sse
 *   must carry a matching `x-auth-token` header.
 */
interface Env {
	SPACELY_API_KEY?: string;
	AUTH_TOKEN?: string;
}
