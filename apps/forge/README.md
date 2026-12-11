# Forge — App e MCP

Canonical source for Forge App/Core, Forge MCP, Pages, Tasks, executor and packaging. The retired `ordax-apps/forge` tree is historical only and must not be used as a product source.

## Official MCP interface

- Product and interface: **Forge App + Forge MCP**, one catalog, one Store and one authority for Projects/Tasks/claims/receipts.
- Local transport: Owner-local MCP over `127.0.0.1`, with an ephemeral bearer in RAM and the Windows SID as local Owner identity. `scripts/forge-mcp-stdio.mjs` is the supported stdio relay.
- Start the local Host with `--forge-local-only`; it does not create Product OAuth sessions, call Supabase or start a remote gateway inside the local process. Edition MCP consent (`--forge-edition-mcp-approve`) and per-repository READ/WRITE/PROCESS grants remain explicit and independent.
- Remote transport: ChatGPT uses the single public endpoint `https://mcp.ordax.com.br/mcp` with Platform OAuth and a typed projection of the Forge App catalog. It is the same Forge MCP product and Store, not a second MCP.
- The retired `@forge-mcp` App ID remains rejected; do not create a parallel public MCP registration. A mention or visual selection grants no permission and proves no execution. Native Owner authorization, scoped repository grants and durable receipts remain independent.

## Validation

Run `npm run validate --prefix apps/forge/product` from the repository root. Windows packaging and packaged E2E are enforced by the standalone Forge workflows.
