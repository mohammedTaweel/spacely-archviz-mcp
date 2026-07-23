import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpAgent } from "agents/mcp";
import { z } from "zod";

/**
 * Spacely ArchViz MCP — remote MCP server exposing the Spacely AI Business API
 * (creative render, auto furnish, magic edit, clear room, style transfer)
 * as Claude tools. Docs: https://github.com/spacely-ai/spacely-ai-business-api
 */

const SPACELY_BASE = "https://business-api.spacely.ai/api/generations";
const PRESETS_URL =
	"https://storage.googleapis.com/spacely-public-assets/presets/business-api-presets-latest.json";

// ---------- helpers ----------

/** Convert common share links (Google Drive / Dropbox) into direct-download URLs. */
function normalizeImageUrl(raw: string): string {
	const url = raw.trim();
	// Google Drive: /file/d/<id>/view  or  open?id=<id>
	const driveFile = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
	if (driveFile) return `https://drive.google.com/uc?export=download&id=${driveFile[1]}`;
	const driveOpen = url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([\w-]+)/);
	if (driveOpen) return `https://drive.google.com/uc?export=download&id=${driveOpen[1]}`;
	// Dropbox: force direct download
	if (/dropbox\.com/.test(url)) {
		const u = new URL(url);
		u.searchParams.set("dl", "1");
		return u.toString();
	}
	return url;
}

interface SpacelyResponse {
	generationId?: string;
	status?: string;
	outputs?: string[];
	message?: string;
	percentage?: number;
	error?: { code?: string; message?: string | string[] };
	[k: string]: unknown;
}

async function callSpacely(
	env: Env,
	path: string,
	body: Record<string, unknown> | null,
	method: "POST" | "GET" = "POST",
): Promise<SpacelyResponse> {
	const res = await fetch(`${SPACELY_BASE}${path}`, {
		method,
		headers: {
			"x-api-key": env.SPACELY_API_KEY,
			...(body ? { "Content-Type": "application/json" } : {}),
		},
		...(body ? { body: JSON.stringify(body) } : {}),
	});
	let data: SpacelyResponse;
	try {
		data = (await res.json()) as SpacelyResponse;
	} catch {
		throw new Error(`Spacely API returned non-JSON (HTTP ${res.status}).`);
	}
	if (!res.ok || data.error) {
		const msg = data.error
			? `${data.error.code ?? "error"}: ${
					Array.isArray(data.error.message) ? data.error.message.join("; ") : data.error.message
				}`
			: `HTTP ${res.status}`;
		throw new Error(`Spacely API error — ${msg}`);
	}
	return data;
}

function formatResult(data: SpacelyResponse): string {
	const lines: string[] = [];
	lines.push(`status: ${data.status ?? "unknown"} (${data.percentage ?? "?"}%)`);
	if (data.generationId) lines.push(`generationId: ${data.generationId}`);
	const outputs = data.outputs ?? [];
	if (outputs.length) {
		lines.push(`outputs (${outputs.length}):`);
		outputs.forEach((u, i) => {
			lines.push(`${i + 1}. ${u}`);
			lines.push(`![render_${i + 1}](${u})`);
		});
	} else if (data.status !== "succeeded") {
		lines.push(
			"No outputs yet. Poll with the spacely_get_generation tool using the generationId above.",
		);
	}
	return lines.join("\n");
}

function ok(text: string) {
	return { content: [{ type: "text" as const, text }] };
}

function fail(e: unknown) {
	return {
		content: [{ type: "text" as const, text: e instanceof Error ? e.message : String(e) }],
		isError: true,
	};
}

// ---------- presets cache ----------

let presetsCache: { at: number; data: unknown } | null = null;

async function getPresets(): Promise<unknown> {
	const TTL = 10 * 60 * 1000;
	if (presetsCache && Date.now() - presetsCache.at < TTL) return presetsCache.data;
	const res = await fetch(PRESETS_URL);
	if (!res.ok) throw new Error(`Failed to fetch presets (HTTP ${res.status}).`);
	const data = (await res.json()) as unknown;
	presetsCache = { at: Date.now(), data };
	return data;
}

function summarize(value: unknown, depth = 0): string {
	const CAP = 40;
	if (Array.isArray(value)) {
		const items = value.slice(0, CAP).map((v) => {
			if (v && typeof v === "object") {
				const o = v as Record<string, unknown>;
				return String(o.id ?? o.value ?? o.name ?? JSON.stringify(o).slice(0, 60));
			}
			return String(v);
		});
		const more = value.length > CAP ? ` …(+${value.length - CAP} more)` : "";
		return items.join(", ") + more;
	}
	if (value && typeof value === "object") {
		const entries = Object.entries(value as Record<string, unknown>);
		return entries
			.map(([k, v]) => {
				if (depth >= 1) return `${k}: ${Array.isArray(v) ? `[${v.length} items]` : typeof v}`;
				return `## ${k}\n${summarize(v, depth + 1)}`;
			})
			.join("\n");
	}
	return String(value);
}

function dig(obj: unknown, path: string): unknown {
	return path
		.split(".")
		.filter(Boolean)
		.reduce<unknown>((acc, key) => {
			if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[key];
			return undefined;
		}, obj);
}

// ---------- MCP agent ----------

export class SpacelyMCP extends McpAgent<Env> {
	server = new McpServer({
		name: "Spacely ArchViz",
		version: "1.0.0",
	});

	async init() {
		const env = this.env;

		this.server.registerTool(
			"spacely_creative_render",
			{
				title: "Creative render (interior / exterior)",
				description:
					"Generate photorealistic architectural renders from an input image (photo, sketch, or 3D screenshot). Supports residential interiors, commercial spaces, exteriors, and event spaces. Use spacely_list_presets to discover valid space/style values. Input image must be a publicly accessible URL (Google Drive share links are auto-converted).",
				inputSchema: {
					input_image_url: z.string().describe("Public URL of the input image"),
					space_type: z
						.enum(["residential", "commercial", "exterior", "event"])
						.default("residential")
						.describe("Space category"),
					space: z
						.string()
						.describe("Space preset, e.g. living_room, bedroom, exterior_home"),
					style: z.string().describe("Style preset, e.g. modern, classic, scandinavian"),
					space_prompt: z.string().optional().describe("Extra instructions about the space"),
					style_prompt: z.string().optional().describe("Extra instructions about the style"),
					creativity_level: z
						.enum(["precise", "balanced", "creative"])
						.default("precise")
						.describe("precise keeps the original geometry; creative allows bigger changes"),
					variations: z.number().int().min(1).max(4).default(2),
					lighting: z.string().optional().describe("Lighting preset (see presets)"),
					color: z.string().optional().describe("Color preset (see presets)"),
					wait_for_result: z
						.boolean()
						.default(true)
						.describe("true = wait for images (sync); false = return generationId immediately"),
				},
			},
			async (a) => {
				try {
					const data = await callSpacely(env, "/creative-render", {
						mode: a.wait_for_result ? "sync" : "async",
						type: a.space_type,
						inputImage: normalizeImageUrl(a.input_image_url),
						space: a.space,
						style: a.style,
						spacePrompt: a.space_prompt ?? "",
						stypePrompt: a.style_prompt ?? "", // sic — field name per Spacely docs
						options: { lighting: a.lighting ?? "", color: a.color ?? "" },
						settings: { creativityLevel: a.creativity_level },
						variations: a.variations,
						speedMode: "standard",
					});
					return ok(formatResult(data));
				} catch (e) {
					return fail(e);
				}
			},
		);

		this.server.registerTool(
			"spacely_auto_furnish",
			{
				title: "Auto-furnish an empty room",
				description:
					"Detect the layout of an empty/unfurnished room photo and generate fully furnished renders in a chosen style.",
				inputSchema: {
					input_image_url: z.string().describe("Public URL of the empty-room image"),
					space: z.string().describe("Space preset, e.g. living_room, bedroom"),
					style: z.string().describe("Style preset, e.g. modern, classic"),
					space_prompt: z.string().optional(),
					style_prompt: z.string().optional(),
					variations: z.number().int().min(1).max(4).default(2),
					wait_for_result: z.boolean().default(true),
				},
			},
			async (a) => {
				try {
					const data = await callSpacely(env, "/auto-furnish", {
						mode: a.wait_for_result ? "sync" : "async",
						inputImage: normalizeImageUrl(a.input_image_url),
						space: a.space,
						style: a.style,
						spacePrompt: a.space_prompt ?? "",
						stylePrompt: a.style_prompt ?? "",
						variations: a.variations,
						speedMode: "standard",
					});
					return ok(formatResult(data));
				} catch (e) {
					return fail(e);
				}
			},
		);

		this.server.registerTool(
			"spacely_magic_edit",
			{
				title: "Magic edit (natural-language image edit)",
				description:
					"Apply a targeted natural-language edit to a room/exterior photo, e.g. 'add a TV', 'remove the rug', 'change the sofa to leather'.",
				inputSchema: {
					input_image_url: z.string().describe("Public URL of the image to edit"),
					prompt: z.string().describe("The edit to apply, in plain language"),
					wait_for_result: z.boolean().default(true),
				},
			},
			async (a) => {
				try {
					const data = await callSpacely(env, "/magic-edit", {
						mode: a.wait_for_result ? "sync" : "async",
						inputImage: normalizeImageUrl(a.input_image_url),
						prompt: a.prompt,
					});
					return ok(formatResult(data));
				} catch (e) {
					return fail(e);
				}
			},
		);

		this.server.registerTool(
			"spacely_clear_room",
			{
				title: "Empty the room",
				description:
					"Remove all furniture and decor from a room photo, producing a clean empty-room render (useful before auto-furnish or virtual staging).",
				inputSchema: {
					input_image_url: z.string().describe("Public URL of the room image"),
					wait_for_result: z.boolean().default(true),
				},
			},
			async (a) => {
				try {
					const data = await callSpacely(env, "/clear-room", {
						mode: a.wait_for_result ? "sync" : "async",
						inputImage: normalizeImageUrl(a.input_image_url),
					});
					return ok(formatResult(data));
				} catch (e) {
					return fail(e);
				}
			},
		);

		this.server.registerTool(
			"spacely_style_transfer",
			{
				title: "Style transfer from a reference image",
				description:
					"Re-render an input space in the visual style of a reference image (e.g. apply a Pinterest photo's style to your own room).",
				inputSchema: {
					input_image_url: z.string().describe("Public URL of your space image"),
					style_reference_url: z.string().describe("Public URL of the style reference image"),
					wait_for_result: z.boolean().default(true),
				},
			},
			async (a) => {
				try {
					const data = await callSpacely(env, "/style-transfer", {
						mode: a.wait_for_result ? "sync" : "async",
						inputImage: normalizeImageUrl(a.input_image_url),
						styleReference: normalizeImageUrl(a.style_reference_url),
						speedMode: "standard",
					});
					return ok(formatResult(data));
				} catch (e) {
					return fail(e);
				}
			},
		);

		this.server.registerTool(
			"spacely_get_generation",
			{
				title: "Get generation status / results",
				description:
					"Poll an async generation by generationId until status is 'succeeded', then read the output image URLs.",
				inputSchema: {
					generation_id: z.string().describe("The generationId returned by a render tool"),
				},
			},
			async (a) => {
				try {
					const data = await callSpacely(env, `/${a.generation_id}`, null, "GET");
					return ok(formatResult(data));
				} catch (e) {
					return fail(e);
				}
			},
		);

		this.server.registerTool(
			"spacely_list_presets",
			{
				title: "List available presets",
				description:
					"Fetch Spacely's live presets catalog (valid spaces, styles, lighting, colors). Call without arguments for an overview, or pass a dot-path like 'residential.styles' to drill into one section.",
				inputSchema: {
					category: z
						.string()
						.optional()
						.describe("Optional dot-path into the presets JSON, e.g. 'exterior' "),
				},
			},
			async (a) => {
				try {
					const presets = await getPresets();
					const target = a.category ? dig(presets, a.category) : presets;
					if (target === undefined)
						return ok(`No such category '${a.category}'. Top-level keys: ${summarize(presets)}`);
					const text = summarize(target).slice(0, 6000);
					return ok(text);
				} catch (e) {
					return fail(e);
				}
			},
		);
	}
}

// ---------- worker entry ----------

export default {
	fetch(request: Request, env: Env, ctx: ExecutionContext) {
		const url = new URL(request.url);

		if (url.pathname === "/") {
			return new Response(
				JSON.stringify({ name: "Spacely ArchViz MCP", endpoint: "/mcp", status: "ok" }),
				{ headers: { "Content-Type": "application/json" } },
			);
		}

		if (url.pathname === "/mcp") {
			// Optional shared-secret gate: set AUTH_TOKEN secret, then send
			// header x-auth-token from the Claude custom-connector settings.
			const required = (env as { AUTH_TOKEN?: string }).AUTH_TOKEN;
			if (required && request.headers.get("x-auth-token") !== required) {
				return new Response("Unauthorized", { status: 401 });
			}
			return SpacelyMCP.serve("/mcp").fetch(request, env, ctx);
		}

		return new Response("Not found", { status: 404 });
	},
};
