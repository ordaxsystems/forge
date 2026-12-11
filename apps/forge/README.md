# Forge — App e MCP

Canonical source for Forge App/Core, Forge MCP, Pages, Tasks, executor and packaging. The retired `ordax-apps/forge` tree is historical only and must not be used as a product source.

## Official MCP interface — local-first stage

- Product and interface: **Forge App + Forge MCP**, one catalog, one Store and one authority for Projects/Tasks/claims/receipts.
- Active connection: Owner-local MCP over `127.0.0.1`, with an ephemeral bearer in RAM and the Windows SID as local Owner identity. `scripts/forge-mcp-stdio.mjs` is the supported stdio relay.
- Start the Host with `--forge-local-only` and `--forge-edition-mcp-approve`. This path does not create Product OAuth sessions, call Supabase or start the remote gateway.
- Direct ChatGPT public gateway (`OrdaX MCP` / Platform OAuth) is deferred until the local flow is fully working and the Owner authorizes the login phase. It must remain a transport to the same Forge App, never a second Store or executor.
- The retired `@forge-mcp` App ID remains rejected; do not create a parallel public MCP registration. A mention or visual selection grants no permission and proves no execution. Native Owner authorization, scoped repository grants and durable receipts remain independent.

## Validation

Run `npm run validate --prefix apps/forge/product` from the repository root. Windows packaging and packaged E2E are enforced by the standalone Forge workflows.
