# OrdaX Forge ? standalone owner

Canonical source for Forge App/Core, Forge MCP, Pages, Tasks, executor and packaging. The retired `ordax-apps/forge` tree is historical only and must not be used as a product source.

## Single ChatGPT MCP connection

- ChatGPT App: `OrdaX MCP` (`@ordax-mcp`), App ID `asdk_app_6ad82c252584819192ac71cf3389e4a6`.
- Public gateway: `https://mcp.ordax.com.br/mcp`.
- The remote Forge tool projection is capped at 64 operations. Internal Desktop/Owner operations remain separate and are not published as a second ChatGPT connection.
- `@forge-mcp` and its old App ID are retired. New requests using that identity fail closed; historical messages remain readable for audit and continuity.
- A mention or visual selection grants no permission and proves no execution. Native Owner authorization, session binding and durable receipts remain independently required.

## Validation

Run `npm run validate --prefix apps/forge/product` from the repository root. Windows packaging and packaged E2E are enforced by the standalone Forge workflows.
