import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { McpAgent } from "agents/mcp";
import { z } from "zod";

const SERVER_NAME = "Spacely ArchViz MCP";
const SERVER_VERSION = "1.0.0";

// Spacely AI Business API — https://github.com/spacely-ai/spacely-ai-business-api
const SPACELY_BASE_URL = "https://business-api.spacely.ai/api/generations";
const PRESETS_URL =
	"https://storage.googleapis.com/spacely-public-assets/presets/business-api-presets-latest.json";

interface SpacelyResult {
	ok: boolean;
	status: number;
	data: unknown;
}

async function spacelyFetch(
	apiKey: string | undefined,
	path: string,
	body?: unknown,
): Promise<SpacelyResult> {
	if (!apiKey) {
		return {
			ok: false,
			status: 0,
			data: {
				error:
					"SPACELY_API_KEY is not configured on this server. Deploy it with: wrangler secret put SPACELY_API_KEY",
			},
		};
	}
	const res = await fetch(`${SPACELY_BASE_URL}${path}`, {
		method: body === undefined ? "GET" : "POST",
		headers: {
			"x-api-key": apiKey,
			...(body === undefined ? {} : { "content-type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	const text = await res.text();
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		data = text;
	}
	return { ok: res.ok, status: res.status, data };
}

function asToolResult(result: SpacelyResult) {
	if (result.ok) {
		return {
			content: [
				{ type: "text" as const, text: JSON.stringify(result.data, null, 2) },
			],
		};
	}
	return {
		content: [
			{
				type: "text" as const,
				text: JSON.stringify(
					{ httpStatus: result.status, response: result.data },
					null,
					2,
				),
			},
		],
		isError: true,
	};
}

// Shared input fields, matching the Business API README.
const modeField = z
	.enum(["sync", "async"])
	.default("sync")
	.describe(
		"sync waits for the render and returns output image URLs directly; async returns a generationId immediately (fetch the result later with get_generation).",
	);
const inputImageField = z
	.string()
	.describe("Publicly accessible URL of the input image.");
const speedModeField = z
	.string()
	.optional()
	.describe('Processing speed mode, e.g. "fast" or "standard".');
const variationsField = z
	.number()
	.int()
	.positive()
	.optional()
	.describe("Number of variations to generate.");
const webhookUrlField = z
	.string()
	.optional()
	.describe(
		"Async mode only: URL that receives a POST callback with the final result when processing finishes.",
	);

export class SpacelyArchVizMCP extends McpAgent<Env> {
	server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

	async init() {
		this.server.registerTool(
			"creative_render",
			{
				title: "Creative Render",
				description:
					"Generate creative architectural renders from an input image for residential, commercial, exterior, or event spaces in a chosen style.",
				inputSchema: {
					mode: modeField,
					type: z
						.string()
						.describe(
							'Space type: "residential", "commercial", "exterior", or "event".',
						),
					inputImage: inputImageField,
					space: z
						.string()
						.describe(
							'Space name, e.g. "living_room", "bedroom", "exterior_home" (see list_presets for valid values).',
						),
					style: z
						.string()
						.describe(
							'Design style, e.g. "modern", "classic" (see list_presets for valid values).',
						),
					spacePrompt: z
						.string()
						.optional()
						.describe("Additional free-text prompt for the space."),
					stylePrompt: z
						.string()
						.optional()
						.describe("Additional free-text prompt for the style."),
					lighting: z
						.string()
						.optional()
						.describe('Lighting preference, e.g. "daylight".'),
					color: z
						.string()
						.optional()
						.describe('Color preference, e.g. "palette_1".'),
					creativityLevel: z
						.string()
						.optional()
						.describe(
							'How faithful to stay to the input image: "precise", "balanced", or "creative". Defaults to "precise".',
						),
					variations: variationsField,
					speedMode: speedModeField,
					webhookUrl: webhookUrlField,
				},
			},
			async ({
				mode,
				type,
				inputImage,
				space,
				style,
				spacePrompt,
				stylePrompt,
				lighting,
				color,
				creativityLevel,
				variations,
				speedMode,
				webhookUrl,
			}) => {
				const body: Record<string, unknown> = {
					mode,
					type,
					inputImage,
					space,
					style,
					settings: { creativityLevel: creativityLevel ?? "precise" },
				};
				if (spacePrompt !== undefined) body.spacePrompt = spacePrompt;
				// The Business API documents this creative-render field as "stypePrompt" (sic).
				if (stylePrompt !== undefined) body.stypePrompt = stylePrompt;
				if (lighting !== undefined || color !== undefined) {
					body.options = { lighting: lighting ?? "", color: color ?? "" };
				}
				if (variations !== undefined) body.variations = variations;
				if (speedMode !== undefined) body.speedMode = speedMode;
				if (webhookUrl !== undefined) body.webhookUrl = webhookUrl;
				return asToolResult(
					await spacelyFetch(this.env.SPACELY_API_KEY, "/creative-render", body),
				);
			},
		);

		this.server.registerTool(
			"style_transfer",
			{
				title: "Style Transfer",
				description:
					"Re-render an input image in the visual style of a reference image.",
				inputSchema: {
					mode: modeField,
					inputImage: inputImageField,
					styleReference: z
						.string()
						.describe("Publicly accessible URL of the style reference image."),
					speedMode: speedModeField,
					webhookUrl: webhookUrlField,
				},
			},
			async ({ mode, inputImage, styleReference, speedMode, webhookUrl }) => {
				const body: Record<string, unknown> = { mode, inputImage, styleReference };
				if (speedMode !== undefined) body.speedMode = speedMode;
				if (webhookUrl !== undefined) body.webhookUrl = webhookUrl;
				return asToolResult(
					await spacelyFetch(this.env.SPACELY_API_KEY, "/style-transfer", body),
				);
			},
		);

		this.server.registerTool(
			"auto_furnish",
			{
				title: "Auto Furnish",
				description:
					"Automatically furnish an empty or unfurnished room photo with furniture and decor in a chosen style.",
				inputSchema: {
					mode: modeField,
					inputImage: inputImageField,
					space: z
						.string()
						.describe(
							'Space name, e.g. "living_room", "bedroom" (see list_presets for valid values).',
						),
					style: z
						.string()
						.describe(
							'Design style, e.g. "modern", "classic" (see list_presets for valid values).',
						),
					spacePrompt: z
						.string()
						.optional()
						.describe("Additional free-text prompt for the space."),
					stylePrompt: z
						.string()
						.optional()
						.describe("Additional free-text prompt for the style."),
					variations: variationsField,
					speedMode: speedModeField,
					webhookUrl: webhookUrlField,
				},
			},
			async ({
				mode,
				inputImage,
				space,
				style,
				spacePrompt,
				stylePrompt,
				variations,
				speedMode,
				webhookUrl,
			}) => {
				const body: Record<string, unknown> = { mode, inputImage, space, style };
				if (spacePrompt !== undefined) body.spacePrompt = spacePrompt;
				if (stylePrompt !== undefined) body.stylePrompt = stylePrompt;
				if (variations !== undefined) body.variations = variations;
				if (speedMode !== undefined) body.speedMode = speedMode;
				if (webhookUrl !== undefined) body.webhookUrl = webhookUrl;
				return asToolResult(
					await spacelyFetch(this.env.SPACELY_API_KEY, "/auto-furnish", body),
				);
			},
		);

		this.server.registerTool(
			"clear_room",
			{
				title: "Clear Room (Empty the Room)",
				description:
					"Remove all furniture and decor from a room photo, producing a render of the empty space.",
				inputSchema: {
					mode: modeField,
					inputImage: inputImageField,
					webhookUrl: webhookUrlField,
				},
			},
			async ({ mode, inputImage, webhookUrl }) => {
				const body: Record<string, unknown> = { mode, inputImage };
				if (webhookUrl !== undefined) body.webhookUrl = webhookUrl;
				return asToolResult(
					await spacelyFetch(this.env.SPACELY_API_KEY, "/clear-room", body),
				);
			},
		);

		this.server.registerTool(
			"magic_edit",
			{
				title: "Magic Edit",
				description:
					'Make targeted edits to a room photo using a natural-language prompt (e.g. "add tv", "remove the rug").',
				inputSchema: {
					mode: modeField,
					inputImage: inputImageField,
					prompt: z
						.string()
						.describe('Description of the edit to apply, e.g. "add plant".'),
					webhookUrl: webhookUrlField,
				},
			},
			async ({ mode, inputImage, prompt, webhookUrl }) => {
				const body: Record<string, unknown> = { mode, inputImage, prompt };
				if (webhookUrl !== undefined) body.webhookUrl = webhookUrl;
				return asToolResult(
					await spacelyFetch(this.env.SPACELY_API_KEY, "/magic-edit", body),
				);
			},
		);

		this.server.registerTool(
			"get_generation",
			{
				title: "Get Generation Result",
				description:
					"Fetch the status and outputs of a generation by its generationId (poll until status is \"succeeded\", then read the outputs array).",
				inputSchema: {
					generationId: z
						.string()
						.min(1)
						.describe("The generationId returned by a generation tool."),
				},
			},
			async ({ generationId }) => {
				return asToolResult(
					await spacelyFetch(
						this.env.SPACELY_API_KEY,
						`/${encodeURIComponent(generationId)}`,
					),
				);
			},
		);

		this.server.registerTool(
			"list_presets",
			{
				title: "List Presets & Configurations",
				description:
					"Fetch the current Spacely presets JSON: supported styles, spaces, options, and preset configurations. Free to call (no credits used).",
				inputSchema: {},
			},
			async () => {
				const res = await fetch(PRESETS_URL);
				const text = await res.text();
				if (!res.ok) {
					return {
						content: [
							{
								type: "text" as const,
								text: JSON.stringify({ httpStatus: res.status, response: text }),
							},
						],
						isError: true,
					};
				}
				return { content: [{ type: "text" as const, text }] };
			},
		);
	}
}

function unauthorized(): Response {
	return Response.json(
		{
			error: "unauthorized",
			message: "This server requires a valid x-auth-token header.",
		},
		{ status: 401 },
	);
}

export default {
	fetch(request: Request, env: Env, ctx: ExecutionContext) {
		const url = new URL(request.url);

		if (url.pathname === "/") {
			return Response.json({
				name: SERVER_NAME,
				version: SERVER_VERSION,
				description:
					"Remote MCP server wrapping the Spacely AI Business API: creative render, style transfer, auto furnish, clear room, magic edit.",
				mcp_endpoint: "/mcp",
				sse_endpoint: "/sse",
				auth: env.AUTH_TOKEN ? "x-auth-token header required" : "none",
				tools: [
					"creative_render",
					"style_transfer",
					"auto_furnish",
					"clear_room",
					"magic_edit",
					"get_generation",
					"list_presets",
				],
				docs: "https://github.com/spacely-ai/spacely-ai-business-api",
			});
		}

		const isMcp = url.pathname === "/mcp";
		const isSse = url.pathname === "/sse" || url.pathname.startsWith("/sse/");
		if (isMcp || isSse) {
			if (env.AUTH_TOKEN && request.headers.get("x-auth-token") !== env.AUTH_TOKEN) {
				return unauthorized();
			}
			if (isMcp) {
				return SpacelyArchVizMCP.serve("/mcp").fetch(request, env, ctx);
			}
			return SpacelyArchVizMCP.serveSSE("/sse").fetch(request, env, ctx);
		}

		return new Response("Not found", { status: 404 });
	},
};
