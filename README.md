# Spacely ArchViz MCP

A remote [MCP](https://modelcontextprotocol.io) server on Cloudflare Workers that wraps the
[Spacely AI Business API](https://github.com/spacely-ai/spacely-ai-business-api) for
architectural visualization: creative renders, style transfer, auto furnishing, room
clearing, and prompt-based magic edits.

Built on the Cloudflare [`agents`](https://npmjs.com/package/agents) SDK (`McpAgent`) with
the streamable HTTP transport at `/mcp` (plus legacy SSE at `/sse`).

## Tools

| Tool | Spacely endpoint | Description |
| --- | --- | --- |
| `creative_render` | `POST /creative-render` | Creative renders for residential/commercial/exterior/event spaces |
| `style_transfer` | `POST /style-transfer` | Restyle an image using a reference image |
| `auto_furnish` | `POST /auto-furnish` | Furnish an empty room photo |
| `clear_room` | `POST /clear-room` | Remove all furniture/decor from a photo |
| `magic_edit` | `POST /magic-edit` | Natural-language image edits ("add plant") |
| `get_generation` | `GET /<generationId>` | Poll async generation results |
| `list_presets` | (public JSON) | List valid spaces, styles, and options |

All generation tools accept `mode: "sync" | "async"` (default `sync`). Async responses
return a `generationId` to poll with `get_generation`, and optionally accept a
`webhookUrl`.

## Deploy

```sh
npm install
npx wrangler login
npx wrangler secret put SPACELY_API_KEY   # required
npx wrangler secret put AUTH_TOKEN        # optional shared secret
npm run deploy
```

When `AUTH_TOKEN` is set, requests to `/mcp` and `/sse` must include a matching
`x-auth-token` header.

## Connect from claude.ai

Settings → **Connectors** → **Add custom connector**, then paste
`https://spacely-archviz-mcp.<your-subdomain>.workers.dev/mcp`.

## Local development

```sh
cp .dev.vars.example .dev.vars   # then fill in SPACELY_API_KEY
npm run dev                      # serves http://localhost:8787/mcp
```

`npm run type-check` type-checks; `npm run cf-typegen` regenerates
`worker-configuration.d.ts` (secrets are declared separately in `src/env.d.ts`).

Never commit `.dev.vars` — it is gitignored.
