MCP P0 (1/4): forge_host_health + forge_work_watch.

## O que muda
- `host_health` (read-only): pid, uptime, edicao, versao, listener HTTP e lag do event loop (null ate a frente do watchdog pousar) via porta opcional `hostInfo` no OrchestratorService/kernel, ligada pela host-application; `listeningInfo()` no browser server.
- `work_watch` (read-only): long-poll da tabela canonica `runs` ate estado terminal (succeeded/failed/interrupted), `no_run`, `run_not_found` ou `timeout` (1-300 s, padrao 30).
- Teto do catalogo remoto 64 -> 96 no lado Forge (`FORGE_REMOTE_MCP_MAX_TOOLS`).

## Por que o teto subiu
O catalogo Owner publicado estava em 63/64; com as 2 ops iria a 65 e o Host falharia ao subir (e o gateway rejeitaria o catalogo). O lado gateway (`ordax-platform` `forge_app_adapter.ts` `validForgeCatalog`) precisa subir junto - PR separado na platform; sem ele (merge + deploy), as 2 tools nao aparecem no catalogo do gateway.

## Forma do input
`host_health`/`work_watch` vivem no catalogo da instancia Forge (via `forge_tool_dispatch`, com o vinculo selecionando o device); nao recebem `device_id` como input - o caminho bridge `forge.app_read` do Runtime lanca um filho fresco e nao enxerga o Host rodando.

## Testes
- Novo `forge-host-health-work-watch.test.mjs`: 7/7.
- Arquivos afetados (loopback, edition-remote-owner, multiproject, presentation, narration, node-native-owner, page-task-links, mcp-first-task-claims, dedicated-project): 58/58.
- `npm run validate` no produto: `check` OK; a suite completa foi interrompida pelo timeout de 1800 s do device sob carga; 5 falhas observadas, todas em arquivos nao tocados por este PR, todas passando isoladas (flakiness de carga: 3 timeouts de 90 s e 2 falhas rapidas em testes de Owner/process).
- Nao toca CHANGELOG nem versao (convencao: o PR de bump documenta; vai para o .52).

## Pendencias (fora deste PR)
- Grant `forge-app-read` pelo dono na Central para o cliente Muse (profile ja existe) - sem ele, o dispatch das 2 ops falha por capability.
- PR da platform com o teto 64 -> 96 + deploy.
- Proximo lancamento do Host para o codigo novo rodar (Host atual: PID 7668, .49).
- Possivel conflito de merge com a frente do watchdog de event loop (tambem edita host-application.mjs, em regiao diferente).
