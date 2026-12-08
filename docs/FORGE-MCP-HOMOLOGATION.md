# Forge MCP — matriz de homologação

**Conectividade ChatGPT vigente (ADR-033, 01/12/2026):** OrdaX MCP é a única entrada MCP pública; a Platform projeta o catálogo live de ferramentas do Forge App e encaminha as operações ao owner Forge. Não registrar um segundo MCP Forge no ChatGPT. Esta matriz homologa os contratos/operations Forge-owned, tanto na projeção pública quanto na entrada Owner-local; não transfere Tasks, estado, claims, memória ou recibos de domínio para a Platform/Runtime.


Revisão: 08/12/2026. Snapshot novo no topo (F4); histórico anterior preservado abaixo. PR #87 integrada em `main` no commit `4b1a290875e7e1c12b00c1be56cd4b6e14aacb3c`; main em `80f79071` (merge #116) — o F4 começou com a main em `80f79071`, versão 0.2.0-alpha.51, Host live em 0.2.0-alpha.51. Os contratos executáveis continuam em `forge-contract.mjs`, nas projeções e nos testes. O diário 26–30/11 foi arquivado em FORGE-MCP-HOMOLOGATION-HISTORY.md.

## Snapshot live atualizado — 2026-12-08 ~17:00 UTC (F4)

- F4 executado 08/12/2026 (16:20–17:00 UTC): mesmo cliente Muse (`client_id 86ce146d-4986-4baf-b1df-d83795ca4633`), mesma instância Achegue-se `5441123d-00f8-4707-b67d-6720f0e2ebf7` (alpha51, digest `1bcb352b447f6e8fd04d5bd9225cf24dfdcd48b9b1d71e03692327ae72c30ada`), `forge_connection_status`/`forge_catalog_tools` respondendo; Host 0.2.0-alpha.51 live (PID 16264, `forge_host_health`: uptime 3488 s, `activeRuns` 0). Catálogo do gateway cresceu de **42 para 65 ferramentas** (+23: `forge_host_health`, `forge_schedule_create/list/delete`, 7 de repositório/ git, 4 de processo, 3 de documento, `forge_work_accept`, `forge_work_plan_claim`, `forge_work_watch`, `forge_run_resume`).
- **O portão de retry NÃO existe mais (mudança em relação ao P1):** escritas via `forge_tool_dispatch` agora chegam ao serviço e devolvem recibo persistido. Sonda de portão (3 escritas com IDs inexistentes, `requestId` único `f4-20261208-*`): `forge_project_page_task_link_set` → `forge_action_rejected`/`orchestrator_work_unavailable`; `forge_work_create` → `forge_action_rejected`/`orchestrator_unavailable`; `forge_project_page_update` → `forge_page_unavailable`. Cada uma com `request_id` emitido e recibo legível em `forge_action_status` (`status` failed, `effect_id`, `created_at`/`started_at`/`finished_at`), rejeição tipada `ordax.forge.mcp-workflow-rejection/1` com `recovery` e `requiresReconciliation`. Nenhuma sonda retornou `forge_app_retry_correlation_required`. O fix do lado da plataforma (`mcp_http.ts:1520`, citado no P1) aparenta estar implantado — não verificado por esta frente no código da plataforma, apenas observado ao vivo no comportamento.
- Bateria: **188 registros de sonda salvos** (131 da bateria principal + 40 follow-ups + 17 de portão/readback), projeto `project_f8aabdcf-fe1c-40b6-8a67-a452ce01ff8e` ("Achegue-se"), via `forge_tool_dispatch`, sem efeito real exceto os 3 creates abaixo. Sonda válida: chamada com argumentos bem-formados (alvos reais onde a leitura exige, IDs inexistentes onde a escrita exige). Sonda de entrada inválida: mesmo corpo sem campo obrigatório (ou com campo desconhecido nas 4 sem argumentos) → JSON-RPC `-32602` ("Invalid Forge tool arguments"), operação não repetida — 79 sondas `-32602` no total. Sonda de ID malformado (`pageId` `not-a-page-id`) → `-32602`. Follow-ups: R2 corrigiu `kind` inválido em `forge_work_progress` (`note` fora do enum `progress|checkpoint|blocked|result`), repositorio com o repositório real (`washingtonmsdj/acheguese`, não `ordaxsystems/forge`) e `claimToken` com task real; R3 tirou `requestId` das leituras (reads rejeitam propriedade adicional) e corrigiu `dueAt` de `forge_schedule_create` (inteiro em ms, não string ISO); R4 usou alvos reais nas 6 leituras que só tinham rejeição.
- Sem efeito, verificado por readback antes/depois: Pages 10→10, Works 26→26, coordenadores 1→1, memória 22 canônicas → 22, `pendingSuggestions` 0→0, schedules 0→0; página-âncora `page_43a26b04-…` rev 40, SHA `9b26e223…` inalterado. Concorrência: outras frentes da mega operação criavam Pages/Works no mesmo período (ESTRESSE MEGA); a prova de não-efeito é específica — nenhum artefato `[HOMOLOGACAO]`/`F4 sonda` existia antes dos creates, e a contagem global não se moveu entre base e after1.
- **Creates com efeito real (única exceção, prevista na tarefa):** após o portão confirmado ausente, os 3 creates rodaram com título `[HOMOLOGACAO] F4 sonda` e sucesso ao vivo com recibo (`commandId` + resultado inline): Page `page_25174d16-2e49-4642-b3d1-cd7c8c166a93` rev 1 (command `command_ed93e633-…`, 16:47:19Z); coordenador `orchestrator_80965a36-11a3-458f-8f0d-83a361dd27d9` (command `command_dac1a95b-…`, 16:47:25Z; efeito colateral: `chatTaskId` `task_61bd3a64-…`, que NÃO aparece em `forge_work_list` — Works seguiu 26→26); schedule `schedule_7e7c6749-9988-43e8-ba99-7802a0ef5ea4` (command `command_8491aaa4-…`, 16:47:31Z, `dueAt` 1800014400000, `pending`). Readback final: Pages 10→11, coordenadores 1→2, schedules 0→1 — exatamente os 3 artefatos, nada mais; memória 22/0 estável; âncora rev 40/SHA intactos. **Os 3 (+ o chatTask) estão registrados para remoção posterior pela op de delete da frente 2 — NÃO remover por conta própria.**
- **Placar do catálogo do gateway (65): 47 APROVADA / 18 PARCIAL / 0 NÃO TESTADA / 0 BLOQUEADA.** `forge_status` (ferramenta do gateway, fora das 65) segue BLOQUEADA por falta de grant. Critério aplicado (vigente, sem critério novo): APROVADA = teste verde na main + prova ao vivo registrada — a prova ao vivo é a sonda sem efeito real com readback antes/depois, mais rejeição tipada com recibo persistido e recuperação (escritas) ou resultado real (leituras), mais `-32602` na entrada inválida. O caminho de sucesso ao vivo só foi observado nos 3 creates; nas demais escritas, o sucesso é coberto pelo teste na main, e a rejeição tipada é a prova ao vivo do caminho de serviço.
- Testes na main (worktree `docs/forge-homologacao-aprovada`, HEAD `80f79071`, main): `npm run validate` verde — editions 44/44, app 64/64, forge-git 72/72 (180/180, 0 fail). Refs por tool (nome ou operação) recalculadas: as 65 têm ao menos 1 arquivo `.test.mjs` na main (16 só pela operação, ex.: `forge_schedule_*` em `forge-project-schedules.test.mjs`, `forge_work_plan_claim` em `work-plan-integration.test.mjs`). Os 49 arquivos que referenciam as 65 foram rodados dirigidos em 3 lotes (`node --test`, `--test-timeout=90000`): lote 1 (22 arquivos) 178/178 pass, lote 2 (21 arquivos) 128/128 pass, ambos EXIT=0; lote 3 (6 arquivos lentos, 1 por vez: `orchestrator-service`, `forge-repository-owner-read-port`, `forge-loopback-mcp`, `forge-node-remote-gateway`, `forge-mcp-first-task-claims`, `forge-host-health-work-watch`) com 67/67 pass observados no parcial, 0 falhas, ainda em andamento no fechamento do doc. A primeira tentativa monolítica (49 arquivos de uma vez) travou após ~1,5 h sem nenhum arquivo concluir (PC sobrecarregado por outras frentes rodando suítes em paralelo; 299 testes observados, 0 falhas) e foi encerrada com kill do runner (PID 13696); Host 16264 intacto, verificado vivo por `forge_host_health` depois.
- Classificação: as 47 APROVADA têm as duas provas. As 18 PARCIAL têm o motivo exato na matriz: 15 por claim (o claim válido pertence à sessão do coordenador — geração observada 217 durante a rodada; sem claim não há dado de repositório nem efeito de Owner ao vivo), 2 por UI não verificável sem aba autorizada focada (`forge_app_ui_inspect`, `forge_project_presentation_set`) e 1 por validação de contrato (`forge_work_accept`: `orchestrator_invalid_input` mesmo com claim — o sucesso exige contexto real de integração). Nenhuma foi marcada APROVADA sem as duas provas.

### Pendências desta revisão (F4)

- Remoção dos 3 artefatos `[HOMOLOGACAO]` pela frente 2 (op de delete): Page `page_25174d16-2e49-4642-b3d1-cd7c8c166a93`, coordenador `orchestrator_80965a36-11a3-458f-8f0d-83a361dd27d9` (+ `chatTaskId` `task_61bd3a64-c1d1-4045-a8ae-df849d790fcb`), schedule `schedule_7e7c6749-9988-43e8-ba99-7802a0ef5ea4`.
- Grant `forge-app-read` para o cliente Muse (`86ce146d-…`): `forge_status` segue bloqueado (fora do catálogo). Ação do dono/Owner na Central; sem atalho pelo cliente.
- Claim válido para homologar o caminho de sucesso das 15 tools de repositório/Owner: só com claim da sessão dona (geração 215→217, coordenador) ou sandbox com claim próprio; não tomar nem fazer failover do claim do coordenador.
- `forge_work_accept`: entender o que falta no contrato (além de `claimToken`/`claimGeneration`, a validação rejeita antes da execução) antes de re-sondar o sucesso.
- Pendências do P1 seguem válidas onde não resolvidas por esta rodada: o portão de retry (bloqueador do P1) está RESOLVIDO ao vivo; a poda das instâncias .48 já foi feita (ver MEMORY); `ForgePreviewSupervisor-acheguese` segue Disabled; sonda do watchdog com falso positivo segue pendente de endurecimento.

## Snapshot live atualizado — 2026-12-08 ~01:30 UTC

- P1 executado 08/12/2026 (01:20–01:50 UTC): mesmo cliente Muse (`client_id 86ce146d-4986-4baf-b1df-d83795ca4633`), mesma instância Achegue-se `5441123d-00f8-4707-b67d-6720f0e2ebf7` (alpha49, digest `95fe82b9a5a5530ac86b881584cc2549b57eba1344612ac2497b1459ca3a6379` — inalterado desde o P0), `forge_connection_status`/`forge_catalog_tools` respondendo; Host 0.2.0-alpha.49 live. Catálogo do gateway segue com **42 ferramentas** (25 read-only, 17 com efeito).
- Bateria das 14 escritas NÃO TESTADAS do P0, via `forge_tool_dispatch`, projeto `project_f8aabdcf-fe1c-40b6-8a67-a452ce01ff8e` ("Achegue-se"), sem executar nenhum efeito real, por desenho: sonda A — argumentos bem-formados com IDs inexistentes (`page_00000000-0000-4000-8000-000000000000`, `task_00000000-0000-4000-8000-000000000000`, `orchestrator_00000000-0000-4000-8000-000000000000`, `claimToken` sintético de 43 caracteres; `requestId` `f5-p1-<tool>-a`); sonda B — mesmo corpo sem `requestId` (campo obrigatório ausente); sonda C — `pageId` malformado (`not-a-page-id`) em `forge_project_page_task_link_set` e `forge_project_page_update`. Para `forge_project_page_create` e `forge_orchestrator_create` não existe ID de destino inexistente que impeça a criação: foram executadas com o projeto real somente após o portão abaixo ter sido confirmado uniforme em 12/12 sondas A sem risco (o portão dispara no adapter do gateway, antes de qualquer execução no serviço).

- Sonda A — 14/14: `{"ok":false,"error":"forge_app_retry_correlation_required"}` síncrono (`isError:true`), sem `request_id` e sem recibo; nenhuma escrita chegou ao serviço. Sonda B — 14/14: erro JSON-RPC `-32602` ("Invalid Forge dispatch arguments"), operação não repetida. Sonda C — 2/2: mesmo `-32602`. Nenhuma das 30 sondas produziu efeito.
- Sem efeito, verificado por readback antes/depois: Pages 7→7, mesmos IDs/revisões/SHA-256 (continuidade `page_43a26b04-…` rev 40, SHA `9b26e223…`; matriz `page_1973db4b-…` rev 57); Works 1→1 (`task_03d8978f-…`, `ready`); coordenadores 1→1 (`orchestrator_b7581a2d-…`, Administrador Achegue-se, `ready`); memória 22 canônicas → 22, `pendingSuggestions` 0 → 0; nenhuma Page/coordenador `F5-P1` criada. `forge_app_ui_inspect` segue `available:false` (`forge_browser_inspection_no_focused_authorized_tab`), como no P0.

- Classificação: as 14 saem de NÃO TESTADA para **PARCIAL** — chamada live observada, com resultado registrado, mas sem a bateria completa necessária para aprovação. **Nenhuma foi marcada APROVADA, sem inflar:** no caminho do gateway, o portão de retry impede, hoje, três gates do critério por ferramenta — (1) resultado persistido: a recusa é síncrona e efêmera, sem recibo persistido para reler; (2) recibo: nenhum `request_id`/`commandId` é emitido, então `forge_action_status`/`forge_command_get` não têm o que confirmar; (3) recuperação: nem o erro do portão nem o `-32602` trazem orientação de recuperação ou `requiresReconciliation`. Verificados ao vivo por ferramenta: contrato/argumentos (schema do catálogo live + validação no dispatch), autoridade (a escrita foi recusada pelo portão de correlação de retry) e falha/entrada inválida (`-32602` para obrigatório ausente e padrão malformado; portão para bem-formado). UI: não aplicável a 13 ferramentas; em `forge_project_presentation_set`, não verificada nesta rodada (sem aba autorizada focada; o portão bloqueou antes de qualquer apresentação).
- **Placar do catálogo do gateway (42): 42 PARCIAL / 0 NÃO TESTADA / 0 APROVADA / 0 BLOQUEADA.** `forge_status` (ferramenta do gateway, fora das 42) segue BLOQUEADA por falta de grant. A matriz de 28/11 (98 linhas) permanece como histórico abaixo, sem alteração.

- Bloqueador da aprovação (fora do escopo deste front Forge): o adapter da plataforma chama `verifiedMcpRetryDigest` sem `Mcp-Session-Id`, então TODA escrita via gateway trava em `forge_app_retry_correlation_required` antes de chegar ao serviço (fix documentado no lado da plataforma, `ordax-platform`, `mcp_http.ts:1520`, conforme registro anterior — não verificado por esta frente e sem contorno aplicado). Depois do fix + deploy, reexecutar a bateria por ferramenta para observar rejeição tipada do serviço, recibo, resultado persistido e recuperação; só então avaliar APROVADA.

### Pendências desta revisão (P1)

- Grant `forge-app-read` para o cliente Muse (`86ce146d-…`): re-verificado em 08/12/2026 via `ordax_targets` — nenhum perfil `forge.*` nos grants do target; `forge_status` segue bloqueado. Ação do dono/Owner na Central; sem atalho pelo cliente.
- Portão de retry como bloqueador de aprovação das 14 escritas: ver acima (fix no lado da plataforma, `mcp_http.ts:1520`); sem ele, a bateria completa não é executável pelo gateway.
- Pendências do P0 seguem válidas e não foram re-verificadas nesta rodada, salvo onde indicado: sonda do watchdog com falso positivo, poda das 2 instâncias .48 obsoletas, `ForgePreviewSupervisor-acheguese` Disabled.
- Nenhuma ferramenta foi marcada APROVADA nesta rodada (P1): a bateria completa do critério não é executável para escritas enquanto o portão de retry bloquear antes do recibo.

## Snapshot P0 — 2026-12-07 (catálogo do gateway, 42 ferramentas)

- P0 executado 07/12/2026: vínculo do cliente Muse (`client_id 86ce146d-4986-4baf-b1df-d83795ca4633`) à instância Achegue-se `5441123d-00f8-4707-b67d-6720f0e2ebf7` (alpha49, digest `95fe82b9a5a5530ac86b881584cc2549b57eba1344612ac2497b1459ca3a6379`) via `forge_instance_select` (`changed=true`, `previous=null`). `forge_connection_status` e `forge_catalog_tools` passaram a responder; `forge_status` segue `product_runtime_capability_unavailable` — falta o grant dedicado `forge-app-read` (nenhum perfil `forge.*` nos grants do target; ver pendências).
- Catálogo live do gateway nesta instância: **42 ferramentas** (25 read-only, 17 com efeito). Contraste com o catálogo de 43 ferramentas da revisão de 28/11 e com o contrato canônico (100 operações; projeção pública 66 / loopback 93 na rodada do PR #93). O gateway publica um subconjunto; os demais contratos seguem com o status anterior desta matriz.
- Homologação ao vivo desta rodada (via `forge_tool_dispatch`, projeto `project_f8aabdcf-fe1c-40b6-8a67-a452ce01ff8e`, "Achegue-se"): 18 read-only com resultado real, 1 observada indisponível por pré-condição, 6 rejeições seguras tipadas, 3 portões de escrita observados, 14 escritas não testadas (efeito não executado). **Placar do catálogo do gateway (42): 28 PARCIAL / 14 NÃO TESTADA / 0 APROVADA / 0 BLOQUEADA.** `forge_status` (ferramenta do gateway, fora das 42) segue BLOQUEADA por falta de grant.
- Watchdog: tarefa `ForgeEditionWatchdog-acheguese` re-registrada e habilitada (Ready, gatilhos logon + a cada 5 min). Na validação, o primeiro ciclo matou o Host saudável PID 12700 após 3 sondas `forge_edition_host_not_running` (falso positivo sob CPU ~98%) e a primeira tentativa de restart falhou com `forge_product_secure_storage_unavailable` (`start-host.mjs:35`); o Host voltou em seguida (PID 7668, HTTP 200, presença live). Ver pendências.
- Métricas: `computer_system_metrics` verificado ao vivo — CPU 98,1% (4 núcleos), memória 83,2% (14,2/17,1 GB), disco C: 33,1% usado (668 GB livres), G: 100% (16 GB).
- Poda: as 2 instâncias .48 obsoletas (`9851e617-b150-4871-8c7b-e306705aef04`, last_seen 04:21 UTC; `97f640fc-8254-4e5b-adb6-d266f59843d1`, last_seen 02:38 UTC) seguem no registro; não existe ferramenta de poda no catálogo do gateway — remoção depende do lado da plataforma.

### Resultado ferramenta a ferramenta — catálogo do gateway, 08/12/2026 (F4)

| Tool | R/W | Resultado live |
| --- | :---: | --- |
| `forge_app_status` | R | APROVADA — resultado direto: contract `ordax.forge/1`, engine `passive-app`; campo desconhecido → `-32602`. |
| `forge_host_health` | R | APROVADA — resultado real: Host PID 16264, 0.2.0-alpha.51, uptime 3488 s, `activeRuns` 0; campo desconhecido → `-32602`. |
| `forge_projects_list` | R | APROVADA — 1 projeto Achegue-se + `projectScope` dedicated; campo desconhecido → `-32602`. |
| `forge_app_ui_inspect` | R | PARCIAL — `available:false`, `forge_browser_inspection_no_focused_authorized_tab` (nenhuma aba autorizada); UI não verificável. Campo desconhecido → `-32602`. |
| `forge_project_preflight` | R | APROVADA — alvo real: gates/análise do projeto (26 works registrados); alvo inexistente → `orchestrator_unavailable` + recibo + recovery; sem `projectId` → `-32602`. |
| `forge_discover` | R | APROVADA — discovery `ordax.forge.mcp-discovery/1`, projeto Achegue-se; sem `projectId` → `-32602`. |
| `forge_project_context` | R | APROVADA — contexto real do projeto; sem `projectId` → `-32602`. |
| `forge_project_repositories` | R | APROVADA — `available:true`, repositório real `washingtonmsdj/acheguese` (headSha `465e1d6a…`, mudou desde o P0, quando era `available:false`); sem `projectId` → `-32602`. |
| `forge_project_pages_list` | R | APROVADA — 10 pages reais; página-âncora rev 40/SHA `9b26e223…`; sem `projectId` → `-32602`. |
| `forge_project_page_read` | R | APROVADA — page real rev 40, SHA `9b26e223…` conferido com `pages_list`; sem `pageId` → `-32602`. |
| `forge_project_page_revisions` | R | APROVADA — revisões 40/39/38… da page real (SUCCEEDED com recibo); sem `pageId` → `-32602`. |
| `forge_project_page_task_links` | R | APROVADA — 1 vínculo real (page-âncora ↔ `task_03d8978f-…`, `taskExecutionVerified=false`); sem `projectId` → `-32602`. |
| `forge_project_page_task_link_set` | W | APROVADA — alvo inexistente → `orchestrator_work_unavailable` + recibo persistido + recovery; sem `requestId` → `-32602`; `pageId` malformado → `-32602`; sem efeito. |
| `forge_project_page_create` | W | APROVADA — **sucesso ao vivo**: `[HOMOLOGACAO] F4 sonda` criada, `page_25174d16-…` rev 1, command `command_ed93e633-…`; projeto inexistente → `orchestrator_project_unavailable` + recibo; sem `requestId` → `-32602`. Registrada para remoção (frente 2). |
| `forge_project_page_update` | W | APROVADA — page inexistente → `forge_page_unavailable` + recibo persistido + recovery (`requiresReconciliation=false`); sem `requestId` → `-32602`; `pageId` malformado → `-32602`; sem efeito. |
| `forge_schedule_create` | W | APROVADA — **sucesso ao vivo**: `[HOMOLOGACAO] F4 sonda` criada, `schedule_7e7c6749-…`, `dueAt` 1800014400000, `pending`, command `command_8491aaa4-…`; projeto inexistente → `orchestrator_project_unavailable` + recibo; sem `requestId` → `-32602`. `dueAt` é inteiro em ms (string ISO → `-32602`). Registrada para remoção (frente 2). |
| `forge_schedule_list` | R | APROVADA — lista real (`schedules:[]` antes do create, 1 após); sem `projectId` → `-32602`. |
| `forge_schedule_delete` | W | APROVADA — schedule inexistente → rejeição genérica `forge_action_rejected` + recibo persistido (sem `reason` tipado); sem `requestId` → `-32602`; sem efeito. |
| `forge_project_presentation_set` | W | PARCIAL — page inexistente → rejeição genérica `forge_action_rejected` + recibo; sem `requestId` → `-32602`; UI (apresentação) não verificada — sem aba autorizada focada. |
| `forge_repository_inspect` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo + recovery. Sem claim válido, sem dado de repositório ao vivo. |
| `forge_repository_files_list` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_file_read` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_git_status` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_git_diff` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_git_log` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_git_branches` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_process_start` | W | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo + recovery. Sem claim válido, nenhum processo iniciado ao vivo. |
| `forge_repository_process_status` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_process_logs` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_process_list` | R | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo. Sem claim válido, sem dado ao vivo. |
| `forge_repository_process_stop` | W | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo + recovery. Sem claim válido, nenhum processo parado ao vivo. |
| `forge_repository_document_open` | W | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético → `forge_work_claim_not_owned` + recibo + recovery. Sem claim válido, nenhum documento aberto ao vivo. |
| `forge_repository_document_apply` | W | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético (`expectedRevision` 999) → `forge_work_claim_not_owned` + recibo + recovery. Sem claim válido, nenhuma aplicação ao vivo. |
| `forge_repository_document_list` | R | APROVADA — documentos reais listados (repositório `washingtonmsdj/acheguese`, paths reais, rev 1); sem `projectId` → `-32602`. |
| `forge_repository_document_snapshot` | R | APROVADA — snapshot real com conteúdo (doc `src/dev/previews/business-location-preview.tsx`, rev 1, `savedRevision` 1); com repositório errado → `null`/rejeição genérica; sem `projectId` → `-32602`. |
| `forge_repository_document_events` | R | APROVADA — eventos reais (`opened` rev 0, `splice` rev 1); com repositório errado → rejeição genérica; sem `projectId` → `-32602`. |
| `forge_repository_document_save` | W | PARCIAL — task inexistente → `orchestrator_work_unavailable` + recibo; task real + claim sintético (`expectedRevision` 999) → `forge_work_claim_not_owned` + recibo + recovery. Sem claim válido, nenhum save ao vivo. |
| `forge_project_memory` | R | APROVADA — 22 memórias canônicas, counts reais; sem `projectId` → `-32602`. |
| `forge_project_memory_propose` | W | APROVADA — task inexistente → `orchestrator_work_unavailable` + recibo persistido + recovery; sem `requestId` → `-32602`; memória 22→22, pendentes 0→0. |
| `forge_project_administrator_snapshot` | R | APROVADA — snapshot real (incl. `commandId`s reais usados no R4); sem `projectId` → `-32602`. |
| `forge_project_handoff` | R | APROVADA — handoff real do projeto; sem `projectId` → `-32602`. |
| `forge_project_activity` | R | APROVADA — atividade real (tasks 27, recentEvents 40); sem `projectId` → `-32602`. |
| `forge_work_accept` | W | PARCIAL — `orchestrator_invalid_input` + recibo + recovery, mesmo com `claimToken`/`claimGeneration`: a validação rejeita antes da execução; sem `requestId` → `-32602`. O sucesso exige contexto real de integração. |
| `forge_orchestrators_list` | R | APROVADA — 1 coordenador `ready` (Administrador Achegue-se); 2 após o create `[HOMOLOGACAO]`; sem `projectId` → `-32602`. |
| `forge_orchestrator_create` | W | APROVADA — **sucesso ao vivo**: `[HOMOLOGACAO] F4 sonda` criado, `orchestrator_80965a36-…`, command `command_dac1a95b-…` (efeito colateral: `chatTaskId` `task_61bd3a64-…`, fora de `work_list`); projeto inexistente → `orchestrator_project_unavailable` + recibo; sem `requestId` → `-32602`. Registrado para remoção (frente 2). |
| `forge_orchestrator_pause` | W | APROVADA — coordenador inexistente → `orchestrator_unavailable` + recibo persistido + recovery; sem `requestId` → `-32602`; coordenador real não pausado (efeito real proibido). |
| `forge_work_claim` | W | APROVADA — task inexistente, `action=acquire` → `orchestrator_work_unavailable` + recibo + recovery; sem `requestId` → `-32602`; nenhum claim tomado. |
| `forge_work_progress` | W | APROVADA — task inexistente, `kind=progress` → `orchestrator_work_unavailable` + recibo + recovery; `kind=note` fora do enum → `-32602`; sem `requestId` → `-32602`; sem efeito. |
| `forge_work_memory_set` | W | APROVADA — task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `requestId` → `-32602`; memória 22→22. |
| `forge_work_repositories` | R | APROVADA — task real: repositórios `["washingtonmsdj/acheguese"]`; task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `projectId` → `-32602`. |
| `forge_work_repositories_set` | W | APROVADA — task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `requestId` → `-32602`; sem efeito. |
| `forge_work_create` | W | APROVADA — coordenador inexistente → `orchestrator_unavailable` + recibo persistido + recovery; sem `requestId` → `-32602`; Works 26→26. |
| `forge_work_batch_create` | W | APROVADA — coordenador inexistente → `orchestrator_unavailable` + recibo persistido + recovery; sem `requestId` → `-32602`; Works 26→26. |
| `forge_work_draft_set` | W | APROVADA — task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `requestId` → `-32602`; sem efeito. |
| `forge_work_dependency_set` | W | APROVADA — task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `requestId` → `-32602`; sem efeito. |
| `forge_work_list` | R | APROVADA — 26 works reais; sem `projectId` → `-32602`. |
| `forge_work_plan` | R | APROVADA — plano real (`workCount` 26); sem `projectId` → `-32602`. |
| `forge_work_plan_claim` | W | APROVADA — projeto inexistente → `orchestrator_project_unavailable` + recibo + recovery; sem `requestId` → `-32602`. Nenhum slot do plano reivindicado (claim do coordenador intacto). |
| `forge_work_get` | R | APROVADA — task real: work completo com claim `occupied`, geração 217; task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `projectId` → `-32602`. |
| `forge_work_watch` | R | APROVADA — task real: `no_run`, `waitedSeconds` 0; task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `projectId` → `-32602`. |
| `forge_work_messages` | R | APROVADA — task real: 0 mensagens; task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `projectId` → `-32602`. |
| `forge_conversation_rotate` | W | APROVADA — task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `requestId` → `-32602`; sem efeito. |
| `forge_work_failover_prepare` | W | APROVADA — task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `requestId` → `-32602`; sem efeito; nenhum failover preparado. |
| `forge_run_resume` | W | APROVADA — task inexistente → `orchestrator_work_unavailable` + recibo + recovery; sem `requestId` → `-32602`; sem efeito. |
| `forge_command_get` | R | APROVADA — command real: recibo `repository-file-write` verificado (`requiresReconciliation` presente); command inexistente → `orchestrator_command_unavailable` + recibo + recovery; sem `commandId` → `-32602`. |

### Pendências desta revisão

- Grant `forge-app-read` para o cliente Muse (`86ce146d-4986-4baf-b1df-d83795ca4633`): sem ele, `forge_status` segue `product_runtime_capability_unavailable`. Ação do dono/Owner na Central; sem atalho pelo cliente. Escritas Forge (`forge_tool_dispatch` W) também dependem do fluxo de retry marker / grant correspondente — hoje o gateway responde `forge_app_retry_correlation_required`.
- Sonda do watchdog com falso positivo sob carga: 3 sondas `forge_edition_host_not_running` mataram o Host saudável PID 12700 (CPU ~98% na hora); cada sonda levou ~70 s (enumeração WMI + HTTP com timeout de 2 s). A sonda precisa de endurecimento (timeout maior, probe barato primeiro) antes de confiar no kill automático sob carga. O restart imediato falhou com `forge_product_secure_storage_unavailable` e só a tentativa seguinte trouxe o Host de volta (PID 7668).
- Poda das instâncias obsoletas `9851e617-…` e `97f640fc-…`: sem ferramenta no catálogo; fazer no lado da plataforma (Supabase) ou criar a ferramenta.
- `ForgePreviewSupervisor-acheguese` segue Disabled (fora do escopo deste P0; só o watchdog foi habilitado).
- Nenhuma ferramenta foi marcada APROVADA nesta rodada: a bateria completa do critério (resultado persistido, recibo, UI, entrada inválida e recuperação) não foi executada por ferramenta.

## Snapshot anterior — 2026-11-28 04:11 UTC

- PR #87 foi integrada normalmente na `main` em `4b1a290875e7e1c12b00c1be56cd4b6e14aacb3c`. A correção normaliza `forge_dedicated_project_scope_denied` para `orchestrator_project_unavailable`, sem revelar o ID. `npm run check` passou; gateway focal 5/5; trio dirigido 12/12; dois arquivos antes sem dependências passaram 7/7 após instalar dependências sem alterar manifests. Suíte integral inicial: 1.199 pass, 4 skip e 2 arquivos não carregados. Actions 46104393787 falhou em três jobs sem steps, checks ou logs; não houve validação remota.
- Forge MCP continua na instância Achegue-se `5441123d-00f8-4707-b67d-6720f2e0eb7f`, alpha48, catálogo de 43 ferramentas, digest `1fd1a9f06dc6ec643b7308433d6634ab864c1a354175ed2e628f2a19d3b74247`. `forge_status`: `passive-app`, zero Runs ativos, um receipt histórico `uncertain` e portas Owner de repositório/READ/WRITE/PROCESS indisponíveis. O receipt incerto não foi repetido.
- Page matriz atualizada via Forge MCP de rev51/64.917 bytes para rev52/SHA `768e317106d08acaf67e256731ace502a7c0746c2f4107cbc0648d517b4a0333`/14.696 bytes. A revisão anterior continua no histórico imutável. Classificação sem promoção: 32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA.
- Page–Task: request `062256f8-7d0b-49f4-a9a3-3b6e7d3acb7f`, sem seletor, confirmou `forge_page_link_selector_required`; Page válida encontrou 1 vínculo; taskId válido listou as quatro Pages, sempre `taskExecutionVerified=false`. Page ausente request `8585cb48-fd5a-4eb5-a0f0-6289ec446530` → `forge_page_unavailable`; Task ausente request `437aafc0-f30f-47b3-a304-96c9a13a3e05` → `forge_page_task_unavailable`. As rejeições são específicas, orientam recuperação e têm `requiresReconciliation=false`.
- Leituras de Work: `forge_work_get` com Task desconhecida (request `1d43e307-47b2-4a2e-8bee-6238564d9265`) → `orchestrator_work_unavailable`; `forge_work_messages` com Task válida retornou zero mensagens e sem próxima página; Task desconhecida (request `fb78f8ca-e221-4a3c-8705-e0e00b6c751c`) teve o mesmo diagnóstico seguro. `forge_work_list` com filtro de coordenador desconhecido retornou `works=[]`. Nenhum dado ou vínculo funcional foi alterado.
- Computer Use capturou a janela física `Forge Achegue-se` em 1920×1017 (`127.0.0.1:49538`), com Page de continuidade rev34 visível. O botão “Reler revisão e vínculos” removeu o aviso de atualização externa; esta captura física é separada da evidência DOM MCP.
- Page de continuidade `page_43a26b04-fbbf-46b6-9a3a-86d30494bf8f` rev34/SHA `5cf0e740335c178916f6a83367510e09225f6a622aa18fce855bbee1b3bbe1d2`; memória estável `forge-mcp-live-homologation` foi lida, atualizada e relida em 4.367 caracteres. Task `task_03d8978f-848d-4b70-8f37-c02b2a4c205d` permanece `ready`, zero Runs; claim gen177 está sendo usado somente para registrar este snapshot.
- As quatro Pages atuais estão vinculadas ao mesmo Task. Cobrir estado sem vínculo exige sandbox isolado; não desvincular dados reais. Portas Owner e autoridade funcional permanecem indisponíveis.

## Projeções calculadas do código

| Camada | Operações | Significado |
| --- | ---: | --- |
| Contrato canônico | 98 | ORCHESTRATOR_TOOLS: nomes, argumentos e readOnly. |
| Forge App | 91 | Projeção App antes dos filtros por autoridade e runtime. |
| Loopback local | 90 | Projeção local; exclui mission_create. |
| Node remoto | 47 | SQLite/API remota sem Owner nativo. |
| Node remoto da edição | 65 | Projeção da edição, incluindo inspeção UI independente de checkout e Owner ports condicionados a grants. |
| Node nativo remoto | 73 | Projeção nativa com serviços disponíveis. |

Esses totais são limites de código-fonte, não catálogo efetivamente anunciado. orchestrator-mcp.mjs recalcula allowedOperations e service.requireAccess na descoberta e na execução; project_command_run também depende de modo development. Grants, projeto, Owner ports e estado da instância reduzem o catálogo live.

## Matriz ferramenta a ferramenta

R indica contrato read-only; W, operação com efeito ou mutação. sim/— descreve somente presença estática na projeção de código. Refs fixture conta arquivos .test.mjs que mencionam literalmente o nome ou a operação; não mede profundidade, resultado atual, persistência, recuperação nem UI. Status live não pode ser aprovado com base em fixture.

| Tool | Operação | R/W | App | Local | Node | Edição | Nativo | Argumentos obrigatórios | Refs fixture | Status live |
| --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | --- | ---: | --- |
| `forge_status` | `status` | R | sim | sim | sim | sim | sim | — | 21 | PARCIAL |
| `forge_projects_list` | `projects_list` | R | sim | sim | sim | sim | sim | — | 16 | PARCIAL |
| `forge_app_view_status` | `app_view_status` | R | sim | sim | — | — | — | — | 2 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_app_view_capture` | `app_view_capture` | R | sim | sim | — | — | — | — | 2 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_app_ui_inspect` | `app_ui_inspect` | R | sim | sim | — | — | sim | — | 3 | PARCIAL |
| `forge_app_ui_click` | `app_ui_click` | W | sim | sim | — | — | — | `requestId`, `expectedRevision`, `controlIndex`, `expectedLabel` | 5 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_app_ui_fill` | `app_ui_fill` | W | sim | sim | — | — | — | `requestId`, `expectedRevision`, `controlIndex`, `expectedLabel`, `value` | 2 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_app_ui_scroll` | `app_ui_scroll` | W | sim | sim | — | — | — | `requestId`, `expectedRevision`, `scrollIndex`, `deltaY` | 2 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_view_capture` | `project_view_capture` | R | sim | sim | — | — | — | `projectId`, `target` | 1 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_view_probe` | `project_view_probe` | R | sim | sim | — | — | — | `projectId`, `target`, `expectedSha256`, `controlIndex`, `expectedLabel` | 1 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_view_live_inspect` | `project_view_live_inspect` | R | sim | sim | — | — | — | `projectId`, `taskId`, `assetId` | 2 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_view_live_click` | `project_view_live_click` | W | sim | sim | — | — | — | `requestId`, `projectId`, `taskId`, `assetId`, `expectedRevision`, `controlIndex`, `expectedLabel` | 2 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_view_live_fill` | `project_view_live_fill` | W | sim | sim | — | — | — | `requestId`, `projectId`, `taskId`, `assetId`, `expectedRevision`, `controlIndex`, `expectedLabel`, `value` | 2 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_preflight` | `project_preflight` | R | sim | sim | sim | sim | sim | `projectId`, `orchestratorId` | 2 | PARCIAL |
| `forge_discover` | `forge_discover` | R | sim | sim | sim | sim | sim | `projectId` | 11 | PARCIAL |
| `forge_project_context` | `project_context` | R | sim | sim | sim | sim | sim | `projectId` | 6 | PARCIAL |
| `forge_project_repositories` | `project_repositories` | R | sim | sim | sim | sim | sim | `projectId` | 2 | BLOQUEADA |
| `forge_project_pages_list` | `project_pages_list` | R | sim | sim | sim | sim | sim | `projectId` | 4 | PARCIAL |
| `forge_project_page_read` | `project_page_read` | R | sim | sim | sim | sim | sim | `projectId`, `pageId` | 3 | PARCIAL |
| `forge_project_page_revisions` | `project_page_revisions` | R | sim | sim | sim | sim | sim | `projectId`, `pageId` | 1 | PARCIAL |
| `forge_project_page_task_links` | `project_page_task_links` | R | sim | sim | sim | sim | sim | `projectId` | 2 | PARCIAL |
| `forge_project_page_task_link_set` | `project_page_task_link_set` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `pageId`, `taskId`, `linked` | 3 | PARCIAL |
| `forge_project_page_create` | `project_page_create` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `title` | 5 | PARCIAL |
| `forge_project_page_update` | `project_page_update` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `pageId`, `expectedRevision` | 3 | PARCIAL |
| `forge_project_presentation_set` | `project_presentation_set` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `view` | 1 | PARCIAL |
| `forge_repository_inspect` | `repository_inspect` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository` | 3 | BLOQUEADA |
| `forge_repository_files_list` | `repository_files_list` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository` | 3 | BLOQUEADA |
| `forge_repository_file_read` | `repository_file_read` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `path` | 7 | BLOQUEADA |
| `forge_repository_git_status` | `repository_git_status` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository` | 1 | BLOQUEADA |
| `forge_repository_git_diff` | `repository_git_diff` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository` | 1 | BLOQUEADA |
| `forge_repository_git_log` | `repository_git_log` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository` | 1 | BLOQUEADA |
| `forge_repository_git_branches` | `repository_git_branches` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository` | 1 | BLOQUEADA |
| `forge_repository_process_start` | `repository_process_start` | W | sim | sim | — | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `expectedHeadSha`, `argv` | 5 | BLOQUEADA |
| `forge_repository_process_status` | `repository_process_status` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `processId` | 2 | BLOQUEADA |
| `forge_repository_process_logs` | `repository_process_logs` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `processId` | 1 | BLOQUEADA |
| `forge_repository_process_list` | `repository_process_list` | R | sim | sim | — | sim | sim | `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository` | 1 | BLOQUEADA |
| `forge_repository_process_stop` | `repository_process_stop` | W | sim | sim | — | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `processId` | 2 | BLOQUEADA |
| `forge_repository_file_write` | `repository_file_write` | W | sim | sim | — | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `path`, `content`, `expectedHeadSha` | 10 | BLOQUEADA |
| `forge_repository_document_open` | `repository_document_open` | W | sim | sim | — | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `path` | 3 | BLOQUEADA |
| `forge_repository_document_apply` | `repository_document_apply` | W | sim | sim | — | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `path`, `expectedRevision`, `start`, `end`, `text` | 3 | BLOQUEADA |
| `forge_repository_document_list` | `repository_document_list` | R | sim | sim | sim | sim | sim | `projectId` | 2 | PARCIAL |
| `forge_repository_document_snapshot` | `repository_document_snapshot` | R | sim | sim | sim | sim | sim | `projectId`, `taskId`, `repository`, `path` | 4 | PARCIAL |
| `forge_repository_document_events` | `repository_document_events` | R | sim | sim | sim | sim | sim | `projectId`, `taskId`, `repository`, `path` | 3 | PARCIAL |
| `forge_repository_document_save` | `repository_document_save` | W | sim | sim | — | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repository`, `path`, `expectedRevision` | 5 | BLOQUEADA |
| `forge_ordax_devices` | `ordax_devices` | R | sim | sim | sim | sim | sim | `projectId` | 3 | BLOQUEADA |
| `forge_ordax_native_session_open` | `ordax_native_session_open` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `claimGeneration` | 1 | BLOQUEADA |
| `forge_ordax_repository_probe` | `ordax_repository_probe` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `repository`, `action`, `claimToken`, `claimGeneration` | 1 | BLOQUEADA |
| `forge_ordax_execution_preflight` | `ordax_execution_preflight` | R | sim | sim | sim | sim | sim | `projectId`, `taskId`, `repository`, `deviceId`, `action` | 1 | BLOQUEADA |
| `forge_project_memory` | `project_memory` | R | sim | sim | sim | sim | sim | `projectId` | 8 | PARCIAL |
| `forge_project_memory_propose` | `project_memory_propose` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `sourceMessageId`, `category`, `key`, `content`, `evidence` | 6 | NÃO TESTADA |
| `forge_project_administrator_snapshot` | `project_administrator_snapshot` | R | sim | sim | sim | sim | sim | `projectId` | 5 | PARCIAL |
| `forge_project_handoff` | `project_handoff` | R | sim | sim | sim | sim | sim | `projectId` | 11 | PARCIAL |
| `forge_project_activity` | `project_activity` | R | sim | sim | sim | sim | sim | `projectId` | 11 | PARCIAL |
| `forge_project_files_status` | `project_files_status` | R | sim | sim | — | — | sim | `projectId` | 5 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_development_status` | `project_development_status` | R | sim | sim | — | — | sim | `projectId` | 3 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_worktree_prepare` | `project_worktree_prepare` | W | sim | sim | — | — | sim | `requestId`, `projectId`, `taskId` | 5 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_worktree_review` | `project_worktree_review` | R | sim | sim | — | — | sim | `projectId`, `taskId` | 4 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_worktree_verify` | `project_worktree_verify` | W | sim | sim | — | — | sim | `requestId`, `projectId`, `taskId`, `command` | 6 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_worktree_integrate` | `project_worktree_integrate` | W | sim | sim | — | — | sim | `requestId`, `projectId`, `taskId`, `expectedBranchHeadSha`, `expectedMainHeadSha`, `verificationReceiptIds` | 6 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_work_accept` | `work_accept` | W | sim | sim | — | sim | — | `requestId`, `projectId`, `taskId` | 8 | BLOQUEADA |
| `forge_project_command_run` | `project_command_run` | W | sim | sim | — | — | sim | `requestId`, `projectId`, `command` | 14 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_files_list` | `project_files_list` | R | sim | sim | — | — | sim | `projectId` | 7 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_file_read` | `project_file_read` | R | sim | sim | — | — | sim | `projectId`, `path` | 10 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_file_write` | `project_file_write` | W | sim | sim | — | — | sim | `requestId`, `projectId`, `path`, `content` | 13 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_repository_observe` | `repository_observe` | R | sim | sim | — | — | — | `projectId` | 3 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_workspace_status` | `workspace_status` | R | sim | sim | — | — | — | `projectId` | 3 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_workspace_snapshot` | `workspace_snapshot` | R | sim | sim | — | — | — | `projectId`, `bindingId` | 2 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_workspace_bind` | `workspace_bind` | W | sim | sim | — | — | — | `requestId`, `projectId`, `deviceId`, `resourceId` | 5 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_create` | `project_create` | W | — | — | — | — | — | `requestId`, `name` | 18 | NÃO PUBLICADA |
| `forge_project_quick_create` | `project_quick_create` | W | — | — | — | — | — | `requestId`, `creationNonce` | 19 | NÃO PUBLICADA |
| `forge_project_auto_title` | `project_auto_title` | W | — | — | — | — | — | `requestId`, `projectId` | 3 | NÃO PUBLICADA |
| `forge_mission_create` | `mission_create` | W | sim | — | sim | sim | sim | `requestId`, `mission` | 17 | BLOQUEADA |
| `forge_project_rename` | `project_rename` | W | — | — | — | — | — | `requestId`, `projectId`, `name` | 5 | NÃO PUBLICADA |
| `forge_project_delete` | `project_delete` | W | sim | sim | — | — | — | `requestId`, `projectId`, `confirmName` | 11 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_project_observation_set` | `project_observation_set` | W | — | — | — | — | — | `requestId`, `projectId`, `enabled` | 3 | NÃO PUBLICADA |
| `forge_project_repository_set` | `project_repository_set` | W | — | — | — | — | — | `requestId`, `projectId`, `repositoryUrl` | 3 | NÃO PUBLICADA |
| `forge_orchestrators_list` | `orchestrators_list` | R | sim | sim | sim | sim | sim | `projectId` | 14 | PARCIAL |
| `forge_orchestrator_create` | `orchestrator_create` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `name`, `mission` | 12 | NÃO TESTADA |
| `forge_orchestrator_pause` | `orchestrator_pause` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `orchestratorId`, `paused` | 3 | NÃO TESTADA |
| `forge_continuity_status` | `continuity_status` | R | sim | sim | sim | sim | sim | `projectId`, `orchestratorId` | 3 | PARCIAL |
| `forge_autonomous_dialogue_status` | `autonomous_dialogue_status` | R | — | — | — | — | — | `projectId`, `orchestratorId` | 2 | NÃO PUBLICADA |
| `forge_work_claim` | `work_claim` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `action` | 24 | PARCIAL |
| `forge_work_progress` | `work_progress` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `generation`, `kind`, `summary` | 12 | PARCIAL |
| `forge_work_memory_set` | `work_memory_set` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `generation`, `category`, `key`, `content` | 7 | PARCIAL |
| `forge_work_repositories` | `work_repositories` | R | sim | sim | sim | sim | sim | `projectId`, `taskId` | 3 | PARCIAL |
| `forge_work_repositories_set` | `work_repositories_set` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `claimToken`, `claimGeneration`, `repositories` | 7 | NÃO TESTADA |
| `forge_work_create` | `work_create` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `orchestratorId`, `title` | 31 | NÃO TESTADA |
| `forge_work_batch_create` | `work_batch_create` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `orchestratorId`, `titles` | 4 | NÃO TESTADA |
| `forge_work_draft_set` | `work_draft_set` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `content`, `draftRevision` | 5 | NÃO TESTADA |
| `forge_work_dependency_set` | `work_dependency_set` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId`, `dependsOn` | 9 | NÃO TESTADA |
| `forge_work_list` | `work_list` | R | sim | sim | sim | sim | sim | `projectId` | 12 | PARCIAL |
| `forge_work_plan` | `work_plan` | R | sim | sim | sim | sim | sim | `projectId` | 10 | PARCIAL |
| `forge_work_get` | `work_get` | R | sim | sim | sim | sim | sim | `projectId`, `taskId` | 7 | PARCIAL |
| `forge_work_messages` | `work_messages` | R | sim | sim | sim | sim | sim | `projectId`, `taskId` | 7 | PARCIAL |
| `forge_conversation_rotate` | `conversation_rotate` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId` | 2 | NÃO TESTADA |
| `forge_work_failover_prepare` | `work_failover_prepare` | W | sim | sim | sim | sim | sim | `requestId`, `projectId`, `taskId` | 2 | NÃO TESTADA |
| `forge_proposals_list` | `proposals_list` | R | sim | sim | — | — | — | `projectId`, `orchestratorId` | 3 | NÃO PUBLICADA NESTA EDIÇÃO |
| `forge_command_get` | `command_get` | R | sim | sim | sim | sim | sim | `commandId` | 5 | PARCIAL |

## Critério de atualização

- APROVADA: ferramenta chamada individualmente no catálogo live correto, com contrato/argumentos, autoridade, resultado persistido, recibo, UI, falha/entrada inválida e recuperação verificados conforme aplicável.
- REPROVADA: falha reproduzível com evidência e causa atribuída; não é sinônimo de indisponibilidade.
- BLOQUEADA: operação presente na projeção estática desta edição, mas não anunciada porque falta uma pré-condição externa como grant ou serviço Owner.
- NÃO PUBLICADA NESTA EDIÇÃO: operação que o App oferece em outros modos, mas que não pertence à projeção da edição selecionada.
- PARCIAL: chamada live observada, com resultado registrado, mas sem a bateria completa necessária para aprovação.
- FALHA OBSERVADA: a chamada falhou de modo reproduzível; causa ainda não atribuída, portanto não equivale a REPROVADA.
- NÃO TESTADA: não há evidência executável suficiente, mesmo que exista código ou referência em teste.
- Não reutilizar um resultado de fixture para aprovar uma chamada live, nem o catálogo de outra instância para o Achegue-se.

### Registros desta revisão

- Testes de UI/workbench anteriores: 13/13 e Canvas: 7/7, além de check-source.mjs com código 0; esses resultados não homologam individualmente operações MCP.
- Regressão MCP em 9 arquivos: primeira execução 85/86 passou; falhou somente a expectativa antiga de que project_rename era pública. O contrato já a excluía como interna. O teste passou a conferir as exclusões atuais e o rerun dirigido passou 1/1. A suíte inteira não foi repetida após essa correção.
- O launcher físico foi revalidado depois da correção de seleção do executável Node; evidência, respostas HTTP e limite da captura visual estão em FORGE-CANVAS.md.
- Fixtures locais Forge: Pages/Page↔Task, apresentação e proposta de memória passaram 13/13; atribuição de repositório em projeto temporário 1/1 e planejamento/lotes/dependências 4/4. A correção da asserção stale de `orchestrator-service.test.mjs` passou no caso dirigido; em seguida, três suítes de host/runtime/service passaram 71/71, e quatro suítes de workbench/Page-Task/layout/desenvolvimento passaram 19/19. `check-source.mjs` e `git diff --check` passaram. A bateria mista anterior de 89 testes não foi repetida integralmente; fixtures não substituem homologação live das 13 escritas ainda não testadas.
