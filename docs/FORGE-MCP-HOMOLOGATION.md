# Forge MCP — matriz de homologação

**Conectividade ChatGPT vigente (ADR-033, 01/12/2026):** OrdaX MCP é a única entrada MCP pública; a Platform projeta o catálogo live de ferramentas do Forge App e encaminha as operações ao owner Forge. Não registrar um segundo MCP Forge no ChatGPT. Esta matriz homologa os contratos/operations Forge-owned, tanto na projeção pública quanto na entrada Owner-local; não transfere Tasks, estado, claims, memória ou recibos de domínio para a Platform/Runtime.

Revisão: 07/12/2026. Snapshot novo no topo; histórico anterior preservado abaixo. PR #87 integrada em `main` no commit `4b1a290875e7e1c12b00c1be56cd4b6e14aacb3c`; main em `0294732` (merge #96, bump .50) — o P0 começou com a main em `2b41d80` (merge #95), versão 0.2.0-alpha.49. Os contratos executáveis continuam em `forge-contract.mjs`, nas projeções e nos testes.

## Snapshot live atualizado — 2026-12-07 ~23:00 UTC

- P0 executado 07/12/2026: vínculo do cliente Muse (`client_id 86ce146d-4986-4baf-b1df-d83795ca4633`) à instância Achegue-se `5441123d-00f8-4707-b67d-6720f0e2ebf7` (alpha49, digest `95fe82b9a5a5530ac86b881584cc2549b57eba1344612ac2497b1459ca3a6379`) via `forge_instance_select` (`changed=true`, `previous=null`). `forge_connection_status` e `forge_catalog_tools` passaram a responder; `forge_status` segue `product_runtime_capability_unavailable` — falta o grant dedicado `forge-app-read` (nenhum perfil `forge.*` nos grants do target; ver pendências).
- Catálogo live do gateway nesta instância: **42 ferramentas** (25 read-only, 17 com efeito). Contraste com o catálogo de 43 ferramentas da revisão de 28/11 e com o contrato canônico (100 operações; projeção pública 66 / loopback 93 na rodada do PR #93). O gateway publica um subconjunto; os demais contratos seguem com o status anterior desta matriz.
- Homologação ao vivo desta rodada (via `forge_tool_dispatch`, projeto `project_f8aabdcf-fe1c-40b6-8a67-a452ce01ff8e`, "Achegue-se"): 18 read-only com resultado real, 1 observada indisponível por pré-condição, 6 rejeições seguras tipadas, 3 portões de escrita observados, 14 escritas não testadas (efeito não executado). **Placar do catálogo do gateway (42): 28 PARCIAL / 14 NÃO TESTADA / 0 APROVADA / 0 BLOQUEADA.** `forge_status` (ferramenta do gateway, fora das 42) segue BLOQUEADA por falta de grant.
- Watchdog: tarefa `ForgeEditionWatchdog-acheguese` re-registrada e habilitada (Ready, gatilhos logon + a cada 5 min). Na validação, o primeiro ciclo matou o Host saudável PID 12700 após 3 sondas `forge_edition_host_not_running` (falso positivo sob CPU ~98%) e a primeira tentativa de restart falhou com `forge_product_secure_storage_unavailable` (`start-host.mjs:35`); o Host voltou em seguida (PID 7668, HTTP 200, presença live). Ver pendências.
- Métricas: `computer_system_metrics` verificado ao vivo — CPU 98,1% (4 núcleos), memória 83,2% (14,2/17,1 GB), disco C: 33,1% usado (668 GB livres), G: 100% (16 GB).
- Poda: as 2 instâncias .48 obsoletas (`9851e617-b150-4871-8c7b-e306705aef04`, last_seen 04:21 UTC; `97f640fc-8254-4e5b-adb6-d266f59843d1`, last_seen 02:38 UTC) seguem no registro; não existe ferramenta de poda no catálogo do gateway — remoção depende do lado da plataforma.

### Resultado ferramenta a ferramenta — catálogo do gateway, 07/12/2026

| Tool | R/W | Resultado live |
| --- | :---: | --- |
| `forge_app_status` | R | PARCIAL — resultado direto: contract `ordax.forge/1`, engine `passive-app`, lista de ferramentas. Uma tentativa anterior falhou com `execution_outcome_unconfirmed` sob contenção; repetida com sucesso. |
| `forge_projects_list` | R | PARCIAL — succeeded; 1 projeto Achegue-se + `projectScope` dedicated com capabilities do PR #91. |
| `forge_app_ui_inspect` | R | PARCIAL — `available:false`, `forge_browser_inspection_requires_one_authorized_tab` (nenhuma aba autorizada no momento). |
| `forge_discover` | R | PARCIAL — discovery `ordax.forge.mcp-discovery/1`, projeto Achegue-se. |
| `forge_project_context` | R | PARCIAL — contexto real do projeto. |
| `forge_project_repositories` | R | PARCIAL — `available:false`, `forge_edition_repository_root_not_selected`, `repositories=[]`. |
| `forge_project_pages_list` | R | PARCIAL — pages reais; page `page_43a26b04-…` rev 40. |
| `forge_project_page_read` | R | PARCIAL — page real rev 40, SHA `9b26e223…` conferido com `pages_list`. |
| `forge_project_page_revisions` | R | PARCIAL — revisões 40/39/38… da page real. |
| `forge_project_page_task_links` | R | PARCIAL — rejeição tipada `forge_page_link_selector_required` (chamada sem `pageId`/`taskId`), recovery orientado, `requiresReconciliation=false`. |
| `forge_repository_document_list` | R | PARCIAL — documentos reais listados. |
| `forge_repository_document_snapshot` | R | PARCIAL — snapshot real do documento (rev 1, conteúdo). |
| `forge_repository_document_events` | R | PARCIAL — eventos reais (`opened` rev 0, `splice` rev 1). |
| `forge_project_memory` | R | PARCIAL — 22 memórias canônicas, counts reais. |
| `forge_project_administrator_snapshot` | R | PARCIAL — snapshot real. |
| `forge_project_handoff` | R | PARCIAL — succeeded. |
| `forge_project_activity` | R | PARCIAL — atividade real (tasks 2, recentEvents 40). |
| `forge_orchestrators_list` | R | PARCIAL — 1 coordenador `ready` (Administrador Achegue-se). |
| `forge_work_repositories` | R | PARCIAL — rejeição tipada `orchestrator_work_unavailable` (task inexistente). |
| `forge_work_list` | R | PARCIAL — 1 work real. |
| `forge_work_plan` | R | PARCIAL — plano real (`workCount` 1, slots 4). |
| `forge_work_get` | R | PARCIAL — rejeição tipada `orchestrator_work_unavailable` (task inexistente). |
| `forge_work_messages` | R | PARCIAL — rejeição tipada `orchestrator_work_unavailable` (task inexistente). |
| `forge_project_preflight` | R | PARCIAL — rejeição tipada `orchestrator_unavailable` (coordenador inexistente). |
| `forge_command_get` | R | PARCIAL — rejeição tipada `orchestrator_command_unavailable` (command inexistente). |
| `forge_orchestrator_pause` | W | PARCIAL — portão observado: `forge_app_retry_correlation_required` (escrita exige retry marker verificado). |
| `forge_work_claim` | W | PARCIAL — portão observado com `action=acquire`: `forge_app_retry_correlation_required`. `action=claim` devolve erro JSON-RPC (valor inválido; o log de novembro usa `acquire`). |
| `forge_work_progress` | W | PARCIAL — dispatch com `claimToken` inválido devolve erro JSON-RPC; efeito não executado; portão de retry não testado com claim válido. |
| `forge_project_page_task_link_set` | W | NÃO TESTADA — escrita; efeito não executado (portão de retry não superado por este cliente). |
| `forge_project_page_create` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_project_page_update` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_project_presentation_set` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_project_memory_propose` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_orchestrator_create` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_work_memory_set` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_work_repositories_set` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_work_create` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_work_batch_create` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_work_draft_set` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_work_dependency_set` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_conversation_rotate` | W | NÃO TESTADA — escrita; efeito não executado. |
| `forge_work_failover_prepare` | W | NÃO TESTADA — escrita; efeito não executado. |

### Pendências desta revisão

- Grant `forge-app-read` para o cliente Muse (`86ce146d-4986-4baf-b1df-d83795ca4633`): sem ele, `forge_status` segue `product_runtime_capability_unavailable`. Ação do dono/Owner na Central; sem atalho pelo cliente. Escritas Forge (`forge_tool_dispatch` W) também dependem do fluxo de retry marker / grant correspondente — hoje o gateway responde `forge_app_retry_correlation_required`.
- Sonda do watchdog com falso positivo sob carga: 3 sondas `forge_edition_host_not_running` mataram o Host saudável PID 12700 (CPU ~98% na hora); cada sonda levou ~70 s (enumeração WMI + HTTP com timeout de 2 s). A sonda precisa de endurecimento (timeout maior, probe barato primeiro) antes de confiar no kill automático sob carga. O restart imediato falhou com `forge_product_secure_storage_unavailable` e só a tentativa seguinte trouxe o Host de volta (PID 7668).
- Poda das instâncias obsoletas `9851e617-…` e `97f640fc-…`: sem ferramenta no catálogo; fazer no lado da plataforma (Supabase) ou criar a ferramenta.
- `ForgePreviewSupervisor-acheguese` segue Disabled (fora do escopo deste P0; só o watchdog foi habilitado).
- Nenhuma ferramenta foi marcada APROVADA nesta rodada: a bateria completa do critério (resultado persistido, recibo, UI, entrada inválida e recuperação) não foi executada por ferramenta.

## Snapshot live atualizado — 2026-11-28 04:11 UTC

- PR #87 foi integrada normalmente na `main` em `4b1a290875e7e1c12b00c1be56cd4b6e14aacb3c`. A correção normaliza `forge_dedicated_project_scope_denied` para `orchestrator_project_unavailable`, sem revelar o ID. `npm run check` passou; gateway focal 5/5; trio dirigido 12/12; dois arquivos antes sem dependências passaram 7/7 após instalar dependências sem alterar manifests. Suíte integral inicial: 1.199 pass, 4 skip e 2 arquivos não carregados. Actions 46104393787 falhou em três jobs sem steps, checks ou logs; não houve validação remota.
- Forge MCP continua na instância Achegue-se `5441123d-00f8-4707-b67d-6720f2e0eb7f`, alpha48, catálogo de 43 ferramentas, digest `1fd1a9f06dc6ec643b7308433d6634ab864c1a354175ed2e628f2a19d3b74247`. `forge_status`: `passive-app`, zero Runs ativos, um receipt histórico `uncertain` e portas Owner de repositório/READ/WRITE/PROCESS indisponíveis. O receipt incerto não foi repetido.
- Page matriz atualizada via Forge MCP de rev51/64.917 bytes para rev52/SHA `768e317106d08acaf67e256731ace502a7c0746c2f4107cbc0648d517b4a0333`/14.696 bytes. A revisão anterior continua no histórico imutável. Classificação sem promoção: 32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA.
- Page–Task: request `062256f8-7d0b-49f4-a9a3-3b6e7d3acb7f`, sem seletor, confirmou `forge_page_link_selector_required`; Page válida encontrou 1 vínculo; taskId válido listou as quatro Pages, sempre `taskExecutionVerified=false`. Page ausente request `8585cb48-fd5a-4eb5-a0f0-6289ec446530` → `forge_page_unavailable`; Task ausente request `437aafc0-f30f-47b3-a304-96c9a13a3e05` → `forge_page_task_unavailable`. As rejeições são específicas, orientam recuperação e têm `requiresReconciliation=false`.
- Leituras de Work: `forge_work_get` com Task desconhecida (request `1d43e307-47b2-4a2e-8bee-6238564d9265`) → `orchestrator_work_unavailable`; `forge_work_messages` com Task válida retornou zero mensagens e sem próxima página; Task desconhecida (request `fb78f8ca-e221-4a3c-8705-e0e00b6c751c`) teve o mesmo diagnóstico seguro. `forge_work_list` com filtro de coordenador desconhecido retornou `works=[]`. Nenhum dado ou vínculo funcional foi alterado.
- Computer Use capturou a janela física `Forge Achegue-se` em 1920×1017 (`127.0.0.1:49538`), com Page de continuidade rev34 visível. O botão “Reler revisão e vínculos” removeu o aviso de atualização externa; esta captura física é separada da evidência DOM MCP.
- Page de continuidade `page_43a26b04-fbbf-46b6-9a3a-86d30494bf8f` rev34/SHA `5cf0e740335c178916f6a83367510e09225f6a622aa18fce855bbee1b3bbe1d2`; memória estável `forge-mcp-live-homologation` foi lida, atualizada e relida em 4.367 caracteres. Task `task_03d8978f-848d-4b70-8f37-c02b2a4c205d` permanece `ready`, zero Runs; claim gen177 está sendo usado somente para registrar este snapshot.
- As quatro Pages atuais estão vinculadas ao mesmo Task. Cobrir estado sem vínculo exige sandbox isolado; não desvincular dados reais. Portas Owner e autoridade funcional permanecem indisponíveis.

## Histórico do ciclo anterior — antes da integração da PR #87

- Page inexistente — 28/11/2026 00:32 UTC: a Page com ID válido mas ausente retornava `forge_action_rejected` no transporte, enquanto `forge_action_status` guardava `forge_page_unavailable` e `requiresReconciliation=false`. A causa era a ausência desse código na `SAFE_NO_EFFECT_WORKFLOW_REJECTION_CODES`. Adicionei o encaminhamento e regressão end-to-end no gateway. Após restart gracioso do Host único pelo launcher oficial a partir do branch local, a mesma instância Forge MCP (`5441123d-00f8-4707-b67d-6720f0e2eb7f`, alpha48/43 ferramentas) passou a devolver `forge_page_unavailable` diretamente e no receipt, com recovery fixo e sem reconciliação. As quatro Pages e respectivas revisões/SHA permaneceram intactas; a ferramenta segue PARCIAL. Gateway+Pages 8/8, `npm run check` e `git diff --check` passaram; a suíte ampla de serviço foi interrompida sem resultado. PR/CI/integração do patch ainda pendentes.

- Fencing de progresso 27/11/2026 22:18 UTC: com claim atual gen153, submeti um `forge_work_progress` usando a geração anterior 152. Forge MCP recusou a chamada como `forge_action_rejected`/`INVALID_ARGUMENT`; `forge_action_status` mostrou apenas `forge_action_rejected`. `forge_work_get` confirmou a claim ainda ocupada em gen153 e o progresso anterior intacto. A resposta live não detalhou a causa nem expôs `requiresReconciliation`. No Forge local, passei a projetar essa rejeição conhecida como `forge_work_claim_not_owned` com reconciliação desnecessária, e o gateway preserva somente esse código allowlisted; regressões MCP + Node gateway passaram 2/2. A ferramenta live continua PARCIAL e requer repetição após atualização da instância para confirmar o diagnóstico pelo transporte remoto.

- Auditoria live 27/11/2026 21:17 UTC: reconfirmei o vínculo OAuth com `Forge Achegue-se` alpha48 e catálogo de 43 ferramentas, digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`. Executei serialmente as 26 ferramentas read-only publicadas; todas retornaram resposta. `forge_project_repositories` continua funcionalmente indisponível com `forge_edition_repository_root_not_selected`; as demais leituras confirmaram projeto, Pages, vínculos, drafts no SQLite, memória, handoff, atividade e Task. Dois probes com IDs válidos no schema, mas inexistentes, foram rejeitados: Page por `forge_page_unavailable` e Task por `orchestrator_work_unavailable`; `forge_action_status` confirmou `requiresReconciliation=false` em ambos, sem replay. Isso valida disponibilidade/readback e tratamento de rejeição, não todos os critérios de aceitação nem aprovação de ferramenta. A matriz permanece 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA e zero APROVADA.

- Comparação catálogo ↔ contrato 27/11/2026 21:25 UTC: no checkout Forge `main` `9cce9907fee75ad5498933c27e04b17649ce93da`, conferi os 43 nomes live únicos contra `ORCHESTRATOR_TOOLS`: os 43 existem no contrato local, sem nome extra live; as 55 operações restantes da projeção não estão publicadas nesta edição. Comparei estruturalmente `inputSchema`, `description` e `annotations` de cada ferramenta por nome; 43/43 coincidem, sem divergências. Catálogo manteve digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`. Isso confirma paridade do contrato para a projeção observada, não execução funcional nem aprovação das ferramentas.

- Ensaio físico 27/11/2026 21:17 UTC: na janela Chrome existente `http://127.0.0.1:59007/`, Computer Use confirmou o Workbench com a única Task `ready`, 30 relatos históricos, nenhuma solicitação pendente e o draft compartilhado `vite.config.ts` na revisão 1 salva. A aba Canvas exibiu `Preview indisponível neste escopo`, coerente com o Host passivo sem root/portas Owner; nenhum pedido foi digitado nem enviado. A captura foi analisada na sessão, sem arquivo durável. A leitura MCP de UI anterior à navegação era Pages (DOM revision `9b935a1600af10d75801845b147b07fba5b9e7a2586d8c06a3d77116ddff0164`); não atribuo a ela atestação do Canvas nem de pixels físicos.

- Continuidade 27/11/2026 21:13–21:17 UTC: `forge_work_claim` pelo conector OAuth atualmente vinculado foi recusado com `forge_mcp_retry_correlation_required`; o Task permaneceu `ready`, claim `released` geração 149, sem lease aceito. Portanto não gravei checkpoint/memória/Page pelo Forge MCP. `forge_project_repositories` segue sem root selecionado; zero bindings, sem URL ou grants Owner READ/WRITE/PROCESS, `executionAuthorized=false`. O receipt histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` continua `uncertain` e sem replay. Nenhum documento, grant, Task, Run, processo, arquivo ou dado funcional do Achegue-se foi alterado.

- Checkpoint 27/11/2026 21:03 UTC: no Host Achegue-se em `127.0.0.1:59007`, a janela Chrome real foi trazida para frente e maximizada por Computer Use; captura física mostrou Pages e a matriz rev42, sem alteração de conteúdo. Forge MCP, após foco, leu o mesmo shell em viewport 1920×1017 (DOM rev `9b935a1600af10d75801845b147b07fba5b9e7a2586d8c06a3d77116ddff0164`, `requiresForeground=true`, `physicalPixelsVerified=false`, `nativeWindowStateVerified=false`); pixel físico e DOM MCP permanecem evidências separadas. A Page rev42 visível ainda descreve snapshot 15:21 UTC e digest antigo `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`; o catálogo atual lido da instância `5441123d-00f8-4707-b67d-6720f0e2ebf7` é digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`, portanto não tratei a Page antiga como snapshot atual. `forge_project_repositories` segue `forge_edition_repository_root_not_selected`; contexto informa zero bindings, sem URL/grants nem portas Owner READ/WRITE/PROCESS, `executionAuthorized=false`; Host `passive-app`, zero Runs e um receipt histórico `uncertain` sem replay. A captura foi analisada na sessão, sem arquivo durável. Nenhum documento, grant, Task, Run, arquivo ou dado funcional do Achegue-se foi alterado.

- Checkpoint 27/11/2026 20:53 UTC: Host local foi encerrado pelo endpoint autenticado e reiniciado pelo launcher canônico; a origem voltou em `127.0.0.1:59007`. A janela de consentimento do launcher não ficou enumerável pelo Computer Use; o processo foi cancelado sem confirmar leitura, e o Host foi restaurado sem root/grant. Pós-restart, Forge MCP continuou na instância `5441123d-00f8-4707-b67d-6720f0e2ebf7`, alpha48, catálogo 43/digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`; as 26 ferramentas read-only do catálogo retornaram sem `isError`. Page da matriz permanece rev42/SHA `3f1d6653c0264f9b0b727362476286616434f258a41b09c48eefa27d1d1fcf4d`. Os cinco drafts compartilhados estão limpos; Task `ready`, claim `released` geração 149, zero Runs e receipt `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` ainda `uncertain` sem replay. `forge_edition_repository_root_not_selected`; portas READ/WRITE/PROCESS falsas. DOM reportou renderer 1920×1017, sem prova física de pixels/janela nativa. Nenhum dado do Achegue-se ou grant foi alterado; sem lease/correlação autêntica, Page e memória live não foram atualizadas. Próximo gate: tornar o consentimento Owner selecionável na sessão local e revalidar catálogo/leitura pelo Forge MCP.

- Último checkpoint (27/11/2026 20:05 UTC): PR #66 foi squash-merged na `main` em `890a791a159436fd42579ea5d5648530abc16599`; CI run 215 (`forge-app`, `edition-contract`, `forge-git`) passou 3/3. `forge-edition-dashboard.test.mjs` passou 5/5; `npm run check`, `git diff --check` e `npm run validate:editions` passaram (37/37). O diagnóstico de catálogo agora explica a raiz Owner ausente nas telas Repositórios e Visão geral. Computer Use confirmou ambas as telas no Host existente, viewport 1920×1017; `forge_app_ui_inspect` retornou DOM rev `15b2c56dfb1dcac9f39bf5e924b841073eb69a7728300cde6bc9191c8afdc8f6`, mantendo `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` como flags MCP separadas. Live: Forge Achegue-se alpha48, 43 ferramentas, digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`, `passive-app`, zero Runs, catálogo indisponível por `forge_edition_repository_root_not_selected`, sem grants/portas Owner e um receipt `uncertain` histórico sem replay. A tentativa de adquirir o claim foi recusada por `forge_mcp_retry_correlation_required`; não houve request aceito nem novo registro Page/memória/progresso. Nenhum arquivo, grant, processo, Run ou dado funcional do Achegue-se foi alterado.
- Checkpoint 27/11/2026 20:35 UTC: PR #68 foi squash-merged em `main` no commit `62b2c325be6908e9e1bd5649583308a385b2a7e3`; CI run 46064295929 passou `forge-app`, `edition-contract` e `forge-git` 3/3. O launcher DEV agora oferece opção opt-in `-AuthorizeRepositoryRead`: seletor nativo de pasta, confirmação explícita para o `primaryRepository` e flag READ isolada; paths com espaços são preservados. Com Host da edição ativo ou `-NoHostStart`, a opção aborta sem consentimento/grant ou restart. Contrato UI 7/7, conjunto dirigido de Owner/edição 14/14 antes do refinamento PowerShell final, `npm run check`, parser PowerShell e `git diff --check` passaram. Revalidação live final às 20:34 UTC: Forge Achegue-se alpha48/43 ferramentas, digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`; `passive-app`, `activeRuns=0`, `uncertainCommands=1`, catálogo `forge_edition_repository_root_not_selected`, portas READ/WRITE/PROCESS falsas. Task `ready`, claim `released` geração 149. `forge_app_ui_inspect` reportou somente DOM do renderer em 1920×1017 (`physicalPixelsVerified=false`; pixels e janela nativa não homologados por esta chamada). O fluxo nativo não foi aberto nem autorizado; nenhum root foi escolhido. Sem lease e sem correlação autêntica de retry não houve registro Page/memória/progresso pelo Forge MCP. Nenhum dado funcional do Achegue-se mudou. Próximo gate: Owner abrir o launcher com `-AuthorizeRepositoryRead`, selecionar o checkout real e consentir; só então revalidar catálogo/read pelo Forge MCP.

- Revalidação live 27/11/2026 03:39–03:43 UTC: `main` remota estava em `901e6aed29263af4c38000decaa1041787708b8e`; catálogo Forge Achegue-se alpha48/43 e digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`. Leitura do status/preflight/repos confirmou `passive-app`, zero Runs, 1 recibo `uncertain`, URL/grant/root/ports Owner ausentes e `executionAuthorized=false`. Handoff/claim, Page e vínculos foram lidos; Page atualizada para rev60, SHA-256 `82323e2e5001b12f9f13fd97d31d4c8fd3bcfe93ae41119a76ed575386e1c4b4`, e memória existente relida. `forge_repository_document_list` retornou 5 documentos do Store; snapshot/eventos de `vite.config.ts` vieram de `canonical_forge_sqlite`, `filesystemEffectVerified=false`. `forge_app_ui_inspect` voltou `forge_browser_inspection_requires_one_authorized_tab`; inspeção física não foi homologada neste ciclo. `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` segue incerto e não foi repetido. Nenhum arquivo/conteúdo do Achegue-se, grant ou processo foi alterado. Claim 102 liberada após checkpoint.
- Revalidação read-only em 27/11/2026 02:34 UTC: Forge MCP Achegue-se alpha48, catálogo 43/digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`; `passive-app`, zero Runs, um recibo histórico `uncertain` e portas Owner de repositório/leitura/escrita/processo indisponíveis. `forge_project_context` reportou workspace `capability_unavailable` com zero bindings; `forge_project_repositories` retornou `forge_edition_repository_root_not_selected`, `executionAuthorized=false`; preflight confirmou `grantVerified=false`, URL de repositório não registrada e leitura autenticada indisponível. `forge_command_get` confirmou o histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` como `uncertain`/reconciliação requerida, sem replay. `forge_app_ui_inspect` e Computer Use em 1920×1017 mostraram o Canvas fechado com “Preview indisponível neste escopo”. Task permaneceu `ready`, zero Runs; claim gen97 foi liberada após readback. Nenhum grant, arquivo, processo ou conteúdo do Achegue-se foi alterado.
- Bateria live read-only em 27/11/2026 02:47:44 UTC: as 26 ferramentas read-only do catálogo atual (43 ferramentas, digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`) foram chamadas individualmente e retornaram sem `isError`: `forge_status`, `forge_projects_list`, `forge_app_ui_inspect`, `forge_project_preflight`, `forge_discover`, `forge_project_context`, `forge_project_repositories`, `forge_project_pages_list`, `forge_project_page_read`, `forge_project_page_revisions`, `forge_project_page_task_links`, `forge_repository_document_list`, `forge_repository_document_snapshot`, `forge_repository_document_events`, `forge_project_memory`, `forge_project_administrator_snapshot`, `forge_project_handoff`, `forge_project_activity`, `forge_orchestrators_list`, `forge_continuity_status`, `forge_work_repositories`, `forge_work_list`, `forge_work_plan`, `forge_work_get`, `forge_work_messages` e `forge_command_get`. Page read/revisions confirmaram a Page canônica rev57, SHA-256 `7c4cdb3b5b644caf5ab3c3dca279dd9df26306765999114d337b8cb877ad7ef2`, vinculada à Task. Os cinco documentos compartilhados listados persistem no Store; `vite.config.ts` está na rev1 salva/limpa (`filesystemEffectVerified=false`) e a leitura retornou dois eventos. Esta bateria demonstra disponibilidade e readback, não aprovação integral; a matriz preserva PARCIAL enquanto faltam os demais gates. Task claim/progress foi usado separadamente para registrar o checkpoint; nenhuma escrita em arquivo, grant, processo ou conteúdo do produto ocorreu.
- Revalidação às 2026-11-27 00:59:17 UTC: `Forge Achegue-se` (`5441123d-00f8-4707-b67d-6720f0e2ebf7`, `0.2.0-alpha.48`) respondeu com 43 ferramentas e digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`, incluindo `forge_app_ui_inspect`.
- O usuário esclareceu em 26/11/2026 que OrdaX MCP é opcional para desenvolver/testar o Forge; checkout local ou outro canal DEV autorizado também é válido. Para operar ou alterar o produto Achegue-se, Forge MCP continua sendo o canal exclusivo. A matriz e as instruções locais refletem essa fronteira.
- Estado live: `passive-app`, zero Runs, um receipt histórico incerto sem replay e Owner repository/read/write/process ports indisponíveis. Task `ready`, claim geração 90 liberado, Page canônica rev56 antes deste checkpoint; nenhum grant/root foi criado.
- O runtime anuncia 43 ferramentas, incluindo `forge_app_ui_inspect` read-only, agora disponível sem checkout Owner. A inspeção retornou o shell Achegue-se e dados do renderer; Computer Use confirmou visualmente a janela. As 22 ferramentas condicionadas a Owner/root/grants continuam ausentes. O catálogo não concede grants.
- Auditoria read-only em 00:18 UTC: `forge_project_repositories` retornou `forge_edition_repository_root_not_selected`, sem grants externos e `executionAuthorized=false`; preflight confirmou `grantVerified=false`, `repository.urlRegistered=false` e leitura autenticada indisponível. O único projeto live é Achegue-se e `project_create` não está publicado. Testes de escrita duráveis aguardam root/grant ou sandbox autorizados; nenhum efeito foi tentado.
- O código desta revisão está na `main` pelo commit `8e1a7b81a03ce9d21f245d25bda88540b6437d60`, filho do HEAD `2052e4e6e846863d982745b66c5eb06982658fe8`. GitHub reportou os checks `forge-git`, `edition-contract` e `forge-app` como sucesso e o workflow `Forge validation` de push como concluído com sucesso; o endpoint de status não contém status contexts. Isso não declara deploy ou release.
- `OrdaX Forge` `0.2.0-alpha.42` é outra instância. A instância selecionada para todo trabalho e registro do Achegue-se é `Forge Achegue-se` acima. OrdaX MCP é opcional para desenvolver o Forge.
- Estado atual das 98 linhas: 32 PARCIAL (chamada live observada, sem cumprir todos os critérios de aceite), 10 NÃO TESTADA, 23 BLOQUEADA por capabilities/Owner ausentes, 26 NÃO PUBLICADA NESTA EDIÇÃO e 7 NÃO PUBLICADA pelo App. Nenhuma operação foi aprovada.
- Leituras live de status/catálogo, Pages, Page↔Task, Tasks, atividade/memória e rascunho compartilhado responderam conforme os contratos; `forge_work_claim`, `forge_work_progress`, `forge_work_memory_set` e `forge_project_page_update` também foram exercitados na Task/Page existentes. `forge_project_page_task_links` exige exatamente um seletor; pedidos sem seletor ou com ambos foram rejeitados como esperado. Consultas com `pageId` isolado e `taskId` isolado retornaram o mesmo vínculo persistido. O schema agora declara a exclusividade via `oneOf`.
- As 11 ferramentas live ainda não testadas são operações de escrita. `forge_projects_list` confirmou que a instância Achegue-se contém somente o projeto Achegue-se; `project_create` não está publicado nesta edição. Como não há alvo isolado e várias operações geram registros duráveis ou bindings imutáveis, seus testes live ficam adiados até existir um projeto sandbox autorizado. Os testes abaixo usam fixtures locais e não mudam a classificação live.
- `forge_repository_document_snapshot` e `forge_repository_document_events` retornaram o rascunho compartilhado já listado na Task atribuída: snapshot na revisão salva 1 e um evento persistido até a revisão 1, ambos da fonte `canonical_forge_sqlite`. São evidências de leitura do Forge Store; `filesystemEffectVerified` permaneceu falso e nenhum arquivo do Achegue-se foi alterado.
- Revalidação live em 15:43 UTC: preflight mantém `runtime.grantVerified=false`, `work.registered=1`, `work.started=0`, `repository.urlRegistered=false` e `repository.authenticatedRead=unavailable`; o catálogo de repositórios continua indisponível por `forge_edition_repository_root_not_selected`, com `executionAuthorized=false`. `forge_command_get` confirmou o comando histórico em estado `uncertain`, sem efeito externo verificado e com reconciliação requerida. Nenhum grant, root ou efeito foi criado.
- `forge_app_ui_inspect` foi publicado após reinício do Host, retornou shell Achegue-se e viewport renderer 1920×1017. Computer Use verificou a janela reaberta em captura física; a imagem foi analisada na sessão, sem arquivo durável. O inspetor não fornece pixels nativos e não homologa resize/navegação de forma abrangente.
- Inspeção física adicional: Pages abriu e mostrou a Page canônica na revisão 17; o retorno ao Workbench manteve Task/editor. Maximizar/restaurar revelou layout empilhado a 931×1013 e retornou às duas colunas; tentativa de reduzir para 768px não teve efeito. Tablet estreito/mobile e outros painéis continuam sem prova.
- Correção e homologação física do viewport tablet (26/11/2026 16:05 UTC): a janela foi de fato redimensionada para 768×1013 (viewport 767×981). DevTools mediu `.app-shell` em 205px + 562px, mas a regra genérica `orchestrator-focus` mantinha `.chat-column` na primeira coluna (`grid-row:2`), deixando `.fd-dashboard` com 205px e a segunda coluna vazia. `ui.css` agora, entre 621px e 820px, fixa o trilho lateral e move `.chat-column` para a segunda coluna na linha de altura integral. Depois de recarregar e aguardar a hidratação MCP, a captura física mostrou navegação à esquerda e dashboard/workbench na área principal; Atividade e Editor empilham sem sobreposição visível, Task selecionada e `vite.config.ts` salvo na revisão 1. A recarga não alterou o Achegue-se; nenhum recibo ou screenshot durável foi salvo. Quatro suítes dirigidas passaram 19/19, `check-source.mjs` e `git diff --check` passaram. A regressão valida a regra responsiva no CSS. Mobile até 620px, Canvas do produto, resize do painel e reconexão seguem sem prova física.
- Homologação física mobile (26/11/2026 16:20 UTC): janela Chrome de 768×1013, zoom do navegador em 150%, viewport CSS medido pelo DevTools em 511×654 e `matchMedia(max-width:620px)=true`. `.app-shell`, trilho e dashboard ocuparam 511px; `documentElement.scrollWidth` e `body.scrollWidth` foram ambos 511px. Inspeção visual confirmou Workbench em uma coluna e navegação interna rolável; não havia overflow horizontal do documento. Task, editor salvo na revisão 1 e 30 registros persistidos continuaram visíveis. Zoom foi restaurado a 100% e DevTools fechado. Teste de regressão dedicado para as regras mobile; nenhuma escrita no Achegue-se.
- Foco e resize físico do Workbench (26/11/2026): janela maximizada em 1920×1080. `Expandir` virou `Restaurar` e deixou o editor ocupar a superfície; a restauração devolveu os dois painéis. O slider acessível `Largura do Canvas em porcentagem` passou de 60% para 68%, alterando visivelmente a divisão, e retornou a 60%. Task, `vite.config.ts` na revisão salva 1 e o conteúdo permaneceram intactos. Inspeção somente visual/local, sem screenshot/recibo durável e sem alteração do Achegue-se.
- Auditoria live renovada em 26/11/2026 16:20 UTC: instância `5441123d-00f8-4707-b67d-6720f0e2ebf7`, Forge `0.2.0-alpha.48`, catálogo com 42 ferramentas, digest `d601e02d29d632e6a1978929aacbad33823f5ec77711eb2e96ed08e4ef479f5f`. `forge_status` informa motor `passive-app`, zero active runs, `repositoryPortAvailable=false`, `repositoryReadPortAvailable=false`, `repositoryWritePortAvailable=false`, `repositoryProcessPortAvailable=false` e um comando incerto no projeto. A matriz live não muda por causa do teste CSS. Sem grant/root novo e sem replay do comando incerto; ainda faltam Canvas do produto, resize de painel e reconexão.
- Canvas mostrou “Aguardando o servidor DEV”/preview indisponível no escopo; rechecagem não abriu processo. Evidências apresentou eventos persistidos e classificou o último relato como não verificado. Retorno à aba Editor manteve o draft salvo na revisão 1. Nenhuma escrita no produto foi feita.
- Um comando histórico `repository_process_start` continua `uncertain` e exige reconciliação; `forge_command_get` confirmou `externalEffectsVerified:false`. O status e o catálogo não anunciam ferramentas de inspeção de processo. Não houve replay nem alteração de arquivo do Achegue-se.
- As 7 operações ausentes da projeção App são internas e NÃO PUBLICADAS pelo MCP App. A existência no contrato não as torna públicas.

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



## Reidratação após recarregamento e inspeção do Canvas — 26/11/2026

- Às 2026-11-26 16:39:36 UTC, após recarregar a página da janela Chrome dedicada do Forge (`http://127.0.0.1:60058/`), a UI voltou ao Workbench com a Task desta missão, 30 registros persistidos, nenhuma solicitação pendente e `vite.config.ts` na revisão salva 1. A leitura do documento pelo Forge MCP confirmou revisão salva 1 e conteúdo já persistido no Store (`filesystemEffectVerified=false`); isto valida reidratação do cliente e do rascunho canônico, não reinicialização do Host nem escrita física no repositório.
- A aba Canvas exibiu “Aguardando o servidor DEV” e “Preview indisponível no escopo deste projeto”. O estado do projeto continua sem root/runtime/ports de repositório autorizados; nenhum processo foi iniciado e nenhum grant foi alterado. O Editor foi restaurado ao fim da inspeção.
- Evidência: observação física Computer Use nesta sessão, sem screenshot/recibo visual durável; leitura/readback do Store pelo Forge MCP. O Achegue-se não foi modificado. A Task geral permanece aberta, sem Run ou aceitação.


## Canvas com estados de indisponibilidade contextualizados — 26/11/2026 2026-11-26 16:53:56 UTC

- A inspeção da UI real mostrou a divergência: o motivo do Host era `forge_preview_scope_unavailable`, mas o título ainda dizia “Aguardando o servidor DEV”. Agora o cartão mostra um título e uma explicação associados ao motivo, cobrindo ausência/ambiguidade de processo, estado de processo/porta, vínculo alterado, escopo indisponível, falha do Host e razão desconhecida.
- A atualização preserva o fechamento por padrão: só abre o Canvas se a prova do Host pertencer ao projeto e trouxer `verified=true`, identidade de processo válida e porta válida. Não exibe reason codes desconhecidos ao usuário.
- Regressão focal `forge-project-workspace-preview.test.mjs`: 9/9; `node --check apps/forge/product/desktop/ui.js`: passou; `git diff --check`: exit 0, apenas avisos de line endings LF/CRLF.
- Homologação física na janela Chrome maximizada em 1920×1080: reload da UI local aplicou o novo título “Preview indisponível neste escopo”, explicação e status. “Verificar conexão do preview” exibiu brevemente o estado de consulta e voltou ao mesmo bloqueio; depois, o Editor foi restaurado com Task, 30 registros e `vite.config.ts` salvo na revisão 1.
- Nenhum processo, root ou grant foi iniciado/criado; nenhum arquivo do Achegue-se foi alterado. Não foi salvo screenshot durável e esta sequência não executou a suíte completa.

## Reidratação imediata da apresentação MCP — 26/11/2026 17:14 UTC

- Correção no Forge local: `orchestrator-ui.mjs` consulta a apresentação persistida logo após `start()` instalar o listener e inspecionar o projeto. Isso remove a espera de até cinco segundos que deixava o indicador sem Task após cold reload; `forge-mcp-live-presentation-ui.test.mjs` passou 3/3 e `git diff --check` passou.
- Após recarregar fisicamente a página Forge em 1920×1080, a primeira árvore de acessibilidade e a captura mostraram a revisão de apresentação 28, Task desta missão, 30 registros, nenhuma solicitação pendente e `vite.config.ts` salvo na revisão 1. O cabeçalho de apresentação ficou totalmente legível após ampliar seu espaço até 420px.
- Forge MCP alpha48: catálogo live 42 ferramentas, digest `d601e02d29d632e6a1978929aacbad33823f5ec77711eb2e96ed08e4ef479f5f`; `forge_status` reportou `passive-app`, zero runs, ports Owner de repositório/leitura/escrita/processo indisponíveis e um comando histórico incerto, mantido sem replay.
- Isto valida reload do cliente/renderer, não reinício do Host, acesso ao repositório nem efeito físico no Achegue-se. Nenhum arquivo do produto foi alterado; não houve execução nem aceitação da Task. Captura analisada na sessão, sem artefato de imagem durável.

## Contagem da janela visível de atividade — 26/11/2026 17:17 UTC

- A atualização live do checkpoint novo apareceu na lista sem reload, porém o cabeçalho continuou mostrando “30 registros persistidos”. A API entrega uma página limitada e o Workbench conta os itens renderizados; esse número não é o total do projeto.
- O texto foi corrigido para “registros exibidos”. `forge-workbench-narration.test.mjs` passou 3/3, `node --check forge-workbench-panels.mjs` e `git diff --check` passaram.
- Reload físico em 1920×1080 confirmou o novo rótulo, a revisão de apresentação 28, Task selecionada e `vite.config.ts` salvo na revisão 1. A observação não salva screenshot durável. Nenhum arquivo do Achegue-se foi alterado; nenhum Host foi reiniciado nem grant/processo criado.


## Paginação live do histórico de atividade — 2026-11-26 17:22:38 UTC

- Pelo botão “Ver histórico anterior”, a interface carregou duas páginas anteriores de `project_activity`: 30 itens, depois 60 e por fim 84. Ao chegar ao cursor final, o botão desapareceu; não foi necessário recarregar a página.
- A captura física em 1920×1080 mostrou o contador “84 registro(s) exibidos”, o checkpoint mais recente e o estado sem solicitações pendentes. Task desta missão permaneceu selecionada e `vite.config.ts` continuou salvo na revisão 1.
- A navegação não alterou conteúdo do produto nem disparou execução; a imagem foi analisada na sessão, sem arquivo durável. O Forge MCP segue com os limites Owner descritos acima.


## Borda da página recente preservada após expansão — 2026-11-26 17:33:30 UTC

- Causa confirmada no Forge local: após a pessoa carregar histórico antigo, a atualização substituía a página limitada recente e descartava a entrada que saía da borda. O renderer agora guarda os itens conhecidos nessa borda depois que o leitor expande o histórico; a posição e o cursor antigo ficam preservados.
- Regressão reproduziu 30 itens recentes + 30 anteriores; ao entrar nova página recente, a lista passa a 61 e mantém exatamente uma cópia do registro que cruzou a borda. `forge-canvas-task-drafts.test.mjs` passou 2/2, `node --check forge-workbench-panels.mjs` e `git diff --check` passaram.
- Prova física: reload e paginação carregaram 85 registros exibidos. Um novo `work_progress` real pelo Forge MCP foi mostrado ao vivo; o contador avançou a 86, a Task continuou selecionada e `vite.config.ts` salvo na revisão 1. Captura 1920×1080 analisada na sessão; sem arquivo de imagem durável.
- Page canônica atualizada por CAS para revisão 30, SHA-256 `2dab2ed004cc0a4a98a7208295a3079e5348d7d63d3b338c5e877879d7476750`; memória da homologação atualizada pelo Forge MCP. Nenhum arquivo do Achegue-se, Host, grant ou processo foi alterado/criado. A Task continua sem Run e sem aceitação.


## Auditoria live de Task e plano — 2026-11-26 17:48:54 UTC

- Catálogo live confirmou `forge_work_list` e `forge_work_plan` como read-only e idempotentes. `work_list` retornou a única Task existente. `work_plan` com `maxParallel=4` retornou 1 trabalho pendente, sem dependências nem bloqueios.
- A entrada inválida `maxParallel=0` foi rejeitada pela validação de schema do conector (mínimo 1). O `work_get` antes e depois permaneceu `ready`, claim `released`, geração 64. A resposta não prova a validação interna do Core; ambas as ferramentas continuam PARCIAL e nenhuma foi promovida a aprovada.
- Revalidação do Host: `passive-app`, zero active runs, catálogo alpha48 com 42 tools e digest estável; ports Owner indisponíveis e o recibo antigo `repository_process_start` permanece `uncertain`, sem replay. Nenhuma Task, dependência, grant, processo ou arquivo do Achegue-se foi alterado.

- Page canônica atualizada por CAS para revisão 31, SHA-256 `808a3cf26313bae5a8654671b4744638b1fcee42f8fe3f175c4d5546ca4d6d80`; memória da homologação atualizada pelo Forge MCP.

## Orientação visual alinhada à tools/list live — 26/11/2026 18:02:45 UTC

- Forge MCP alpha48 revalidado: 42 ferramentas, digest `d601e02d29d632e6a1978929aacbad33823f5ec77711eb2e96ed08e4ef479f5f`; `forge_status` permaneceu `passive-app`, zero active runs, um comando histórico incerto e Owner ports de repositório/leitura/escrita/processo indisponíveis. A lista live não inclui `forge_app_ui_*`, `forge_app_view_*` ou `forge_project_view_*`; a chamada estática `forge_app_ui_inspect` retorna `Unknown Forge tool`. A operação segue não homologada.
- Causa no Forge local: os contextos MCP nomeavam ferramentas visuais sem relacionar cada chamada ao catálogo publicado na conexão. A política de autoridade já filtra pela edição e pelas capacidades do Owner. Corrigimos as instruções compartilhadas para exigir `tools/list` atual e não despachar nomes ausentes; nenhum tool, grant ou caminho paralelo foi adicionado.
- Verificação local: `forge-executor-context.test.mjs` passou 7/7; `node --check` nos dois arquivos alterados e `git diff --check` passaram. Avisos de CRLF/LF são apenas de line endings. Código e documentação seguem no checkout local, sem commit/push.
- Evidência física Computer Use, janela Chrome `Forge Achegue-se` em 1920×1080: Workbench em dois painéis; Task correta selecionada; checkpoint live visível; 87 registros exibidos, sem solicitação pendente; `vite.config.ts` salvo na revisão 1. Captura analisada na sessão, sem imagem/recibo durável.
- Registro canônico pelo Forge MCP: claim da Task geração 66, Page revisada por CAS para revisão 32, SHA-256 `d07e476cb432de72b5c8324b375cf7ffcbea73a76a27114bf0aef07341408b13`, memória estável atualizada e progresso lido de volta; claim liberado. A Task permanece `ready`, sem Run e sem aceitação.
- Achegue-se não foi alterado. Nenhum arquivo de produto foi lido, nenhum processo/root/grant foi criado e nenhum teste do produto foi executado. O recibo `repository_process_start` permanece `uncertain`, `externalEffectsVerified=false`, sem replay.

## Revalidação após restart do Host — 2026-11-26 18:18 UTC

- O Host local foi reiniciado pelo fluxo oficial e o Forge MCP selecionado permaneceu online em alpha48. `forge_discover` carregou `guidanceRevision=2026-11-26.1`; catálogo live: 42 ferramentas, digest `d601e02d29d632e6a1978929aacbad33823f5ec77711eb2e96ed08e4ef479f5f`. A lista não inclui `forge_app_ui_*`, `forge_app_view_*` nem `forge_project_view_*`; a regra é não despachar esses nomes. `forge_status`: `passive-app`, zero active runs, Owner read/write/process ports indisponíveis e um comando histórico uncertain sem replay.
- Computer Use na janela reaberta confirmou projeto Achegue-se, Workbench, Task selecionada, 30 registros exibidos com botão de histórico anterior, nenhuma solicitação pendente e `vite.config.ts` salvo na revisão 1. A leitura anterior com 87 registros é histórica; o estado atual após reinício é a página recente de 30. Nenhuma captura durável.
- Forge MCP atualizou e releu a Page canônica rev33, SHA-256 `5e5d82d6084e8979221b90abaf91c63bdc9ef06f56201d972d6ca29667980831`, e a memória `forge-mcp-live-homologation`. Task segue `ready`, sem Runs, claim geração 67 liberado; o recibo histórico de `repository_process_start` continua uncertain. Nenhum efeito no produto Achegue-se.
- Forge local: teste `forge-executor-context.test.mjs` 7/7, `node --check` e `git diff --check` aprovados. A alteração permanece local, sem commit/push.

## Auditoria live das 25 ferramentas read-only — 2026-11-26 18:25 UTC

- Reconsultado o catálogo da edição Achegue-se: alpha48, 42 ferramentas e digest `d601e02d29d632e6a1978929aacbad33823f5ec77711eb2e96ed08e4ef479f5f`. As 25 ferramentas live com `readOnlyHint=true` foram chamadas individualmente; 25/25 respostas vieram sem erro de tool/transport. Isso não satisfaz por si só os critérios de aprovação da matriz: permanecem necessárias entradas inválidas, falhas, persistência/recuperação e UI conforme o contrato aplicável; nenhuma foi promovida.
- Projetos, preflight, discovery/contexto e catálogo de repositórios concordam: apenas Achegue-se, URL/root não registrado, `grantVerified=false`, repositório indisponível por `forge_edition_repository_root_not_selected`, sem autorização de execução. O assignment da Task para `washingtonmsdj/acheguese` é metadado e `executionAuthorized=false`.
- Páginas/lista/revisões/vínculos concordam em Page rev33 e Task correta antes deste checkpoint. A lista contém cinco documentos; o `vite.config.ts` compartilhado está salvo rev1/`dirty=false`. Snapshot e eventos vêm de `canonical_forge_sqlite`; `filesystemEffectVerified=false`. Memória tem cinco registros; Work/handoff/plano concordam em uma Task ready, zero Runs, claim liberado, sem pendências. Atividade: 40 itens recentes até seq 480; orquestrador ready. `continuity_status` devolveu `disabled/legacy_record_only`, sem envios automáticos.
- O snapshot administrativo mostrou 12 recibos históricos de escrita (com readback atual não verificado) e uma lista limitada de processos antigos; nenhum foi repetido. `command_get` confirmou novamente `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` como `uncertain`, efeito externo não verificado e reconciliação requerida. Nenhum processo ou efeito no produto ocorreu neste ciclo.
- Page canônica atualizada via Forge MCP para revisão 34, SHA-256 `a070b68d7a1eb46cbf1af71a8494f29a53a8696b40954ebbb7e586c83518b285`; memória estável e checkpoint da Task atualizados/revistos, claim geração 68 liberado. A matriz permanece em 30 PARCIAL, 12 NÃO TESTADA, 22 BLOQUEADA, 27 NÃO PUBLICADA NESTA EDIÇÃO e 7 NÃO PUBLICADA PELO APP; nenhum resultado de fixture substitui a homologação live.

## Contrato de Page ID e falhas live — 2026-11-26 18:43 UTC

- Causa reproduzida no Forge local: o serviço valida Page IDs como `page_<UUID>`, mas o contrato MCP usava o identificador genérico do projeto. Corrigi o schema para `^page_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$` (41 caracteres) em leitura, revisões, vínculos, atualização e apresentação; `project_page_task_links` anuncia `oneOf` e mantém exatamente um seletor. As rejeições seguras para Page/projeto/Task ausentes passaram a incluir orientação limitada.
- Testes locais: `orchestrator-service.test.mjs` focal passou 1/1; Pages e Page↔Task passaram 6/6, com persistência após restart e asserções do schema; `node --check` e `git diff --check` passaram.
- Host local reiniciado pelo endpoint de sessão e `open-edition-ui.ps1 -Edition acheguese`. O catálogo Forge MCP permaneceu com 42 ferramentas e novo digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`; os seis schemas live confirmam o mesmo formato estrito. ID malformado foi rejeitado no schema (`-32602`). Page ausente e Page↔Task sem seletor/com dois seletores terminaram em estado `failed`, com razões específicas (`forge_page_unavailable` / `forge_page_link_selector_required`) e `requiresReconciliation=false`, conferidas por `forge_action_status`; nenhuma foi repetida como efeito incerto.
- As leituras válidas com `pageId` e com `taskId` isolados retornaram o mesmo vínculo persistido com `taskExecutionVerified=false`. A Page canônica segue rev34 durante esta inspeção. `forge_status`: `passive-app`, zero Runs e um comando histórico `repository_process_start` ainda uncertain, sem replay; Owner read/write/process ports indisponíveis.
- Inspeção física Computer Use após o restart: janela maximizada em 1920×1080, Achegue-se/Workbench, Task desta missão, 30 registros exibidos, nenhuma solicitação pendente e `vite.config.ts` salvo rev1; observação sem screenshot durável. A chamada MCP estática `forge_app_ui_inspect` não é publicada e respondeu `Unknown Forge tool`.
- Nenhum arquivo ou processo do Achegue-se foi tocado; nenhum grant/root foi criado. A classificação da matriz permanece inalterada: os casos de falha acrescentam evidência PARCIAL, mas não bastam para aprovar as ferramentas.
- Fechamento pelo Forge MCP: Page canônica atualizada e relida em revisão 35, SHA-256 `e0d4484561f811ef9b5d9390af4cf7c5daff0d0da05af9380a1cea79e8eb59d8`; a memória estável e o checkpoint da Task foram atualizados. Claim geração 69 liberado; Task permanece `ready`, sem Runs. A matriz e esta homologação continuam locais, sem commit/push.

## Validação da entrada de projectId em discovery — 2026-11-26 18:50 UTC

- Uma chamada `forge_discover` com o nome `acheguese` no campo `projectId` foi rejeitada como `INVALID_ARGUMENT`; `forge_action_status` confirmou estado terminal `failed`. O teste usou um valor de chamador inválido e não indica defeito do contrato. Com o ID canônico `project_f8aabdcf-fe1c-40b6-8a67-a452ce01ff8e`, discovery retornou o projeto Achegue-se e confirmou Forge MCP exclusivo, sem root/workspace/ports autorizados e sem execução nativa.
- Page canônica atualizada e relida pelo Forge MCP em revisão 36, SHA-256 `5acc552d71da2585adaeed892941b15075bdd69157b6b70fb858fc80094d06ae`. Memória estável e checkpoint Task atualizados; claim geração 70 liberado. Task `ready`, zero Runs. Nenhum efeito no Achegue-se; matriz permanece inalterada.

## Diagnóstico de Task ausente em snapshots e eventos — 2026-11-26 19:05 UTC

- Falha live reproduzida em `forge_repository_document_snapshot`: um ID sintaticamente válido, mas inexistente no projeto, terminava `failed` com texto genérico. No Forge local, mapeei `orchestrator_work_unavailable` para uma rejeição limitada com `forge_work_list` como recuperação; snapshot e eventos são read-only e retornam `requiresReconciliation=false`. A regressão focal agora cobre `repository_document_snapshot` e `repository_document_events`: 1/1; `node --check` e `git diff --check` passaram (somente avisos de line endings).
- Host Achegue-se identificado pelo PID/edição, validado via sessão autenticada contra o ID canônico do projeto e encerrado por `/api/shutdown` (HTTP 202, saída confirmada); `open-edition-ui.ps1 -Edition acheguese` abriu a instância local em `127.0.0.1:60047`. Após o restart, o Forge MCP selecionado continuou alpha.48, 42 ferramentas, digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`.
- Leituras negativas live de snapshot e eventos, seguidas por `forge_action_status`, confirmaram o mesmo diagnóstico estruturado `orchestrator_work_unavailable`, recuperação para consultar `forge_work_list` e terminal `failed`, sem reconciliação. Leitura positiva do `vite.config.ts` confirmou rascunho compartilhado salvo na revisão 1, `dirty=false`, `filesystemEffectVerified=false`.
- A matriz continua PARCIAL para esta leitura; não houve promoção por um único caso de erro. Task permanece `ready`, zero Runs; status `passive-app`, Owner read/write/process indisponíveis e recibo histórico incerto preservado sem replay. Nenhum arquivo do produto Achegue-se foi lido ou alterado fora do Forge MCP; código e documentação do Forge seguem locais, sem commit/push.
- Registro canônico pelo Forge MCP: Page rev38, SHA-256 `61b9ea7d6d89a7314deb4b6eefddc4867fe047c4109bba45ba8891e527ab70b6`; memória estável relida em 7.814 caracteres; checkpoint Task salvo. Claim geração 72 liberado e relido; Task `ready`, sem Runs.

## Diagnóstico de coordenador ausente em continuity_status — 2026-11-26 19:13 UTC

- `forge_continuity_status` válido confirmou `legacy_record_only`, `disabled` e `automaticGPTSends=false`. Coordenador inexistente terminava em falha genérica; o Forge local agora mapeia `orchestrator_unavailable` para consultar `forge_orchestrators_list`, com `requiresReconciliation=false` por ser leitura.
- A regressão focal `MCP safe workflow rejection` passou 1/1 cobrindo Task ausente em snapshot/eventos e coordenador ausente em continuidade. `node --check` e `git diff --check` passaram.
- Host Achegue-se identificado no checkout, validado via sessão autenticada pelo ID canônico, encerrado por `/api/shutdown` (HTTP 202 e saída confirmada) e reaberto por `open-edition-ui.ps1 -Edition acheguese` em `127.0.0.1:64306`.
- Live após restart: catálogo de 42 ferramentas, digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`; coordenador válido continuou disabled; o ausente terminou `failed` e `forge_action_status` confirmou `orchestrator_unavailable`, recuperação `forge_orchestrators_list` e `requiresReconciliation=false`. Matriz continua PARCIAL.
- Nenhuma escrita no Achegue-se, criação de Task/Run, grant ou replay. Receipt histórico incerto permanece sem reconciliação.
- Registro pelo Forge MCP: Page rev39, SHA-256 `1b812345b4ad671a5e57be3bf7e61db5f83f2508d13453867684c78bbd8010bb`; memória estável relida com 7.791 caracteres e checkpoint salvo. Claim geração 73 liberado e relido; Task `ready`, zero Runs.

## Rejeição de projectId fora do escopo da edição — 2026-11-26 19:18 UTC

- O Forge local também mapeia `orchestrator_project_unavailable` para consultar `forge_projects_list`; a regressão focal passou 1/1 junto com os diagnósticos anteriores. A causa vem do serviço em contextos não fixados a uma única edição.
- No Forge MCP live de Achegue-se, `forge_project_context` recebeu um ID válido no formato, porém diferente do projectId autorizado. A camada de escopo rejeitou a chamada com `INVALID_ARGUMENT`; `forge_action_status` confirmou terminal `failed` com resposta genérica. A resposta não demonstra o mapeamento do serviço nessa edição: o bloqueio ocorreu antes do despacho e preserva o escopo fixo.
- A leitura válida continua retornando Achegue-se; catálogo 42/digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`, zero Runs e Owner ports indisponíveis. Nenhum projeto, grant ou dado foi alterado. `project_context` permanece PARCIAL.
- Registro pelo Forge MCP: Page rev40, SHA-256 `e28a3368a7f959a2273177207d3ed82f7ca9e08f809b1201fc968a4b6d8bd28a`; memória estável relida em 7.770 caracteres e checkpoint atualizado. Claim geração 74 liberado e relido; Task `ready`, sem Runs.

## Diagnóstico de recibo commandId ausente — 2026-11-26 19:30 UTC

- No Forge local, `orchestrator_command_unavailable` agora retorna diagnóstico MCP limitado: consultar recibos em `forge_project_administrator_snapshot` ou `forge_project_handoff`, sem replay. A regressão focal `MCP safe workflow rejection` passou 1/1; `node --check` e `git diff --check` passaram.
- Host local da edição Achegue-se validado por sessão autenticada e `projects_list` contra o ID canônico; encerrado via `/api/shutdown` (HTTP 202, PID 13548 saiu) e reaberto pelo launcher oficial em `127.0.0.1:52484`.
- No Forge MCP selecionado, leitura do recibo histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` confirmou `uncertain`, `requiresReconciliation=true`, `externalEffectsVerified=false`; nenhuma repetição. `forge_command_get` para ID sintaticamente válido ausente retornou `INVALID_ARGUMENT`; `forge_action_status` registrou `failed` com texto genérico. Assim, a nova mensagem específica não foi observada pela conexão live e o mapeamento local permanece sem homologação nessa edição.
- Catálogo live permanece alpha48, 42 ferramentas/digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`; `passive-app`, zero Runs e Owner ports de repositório/leitura/escrita/processo indisponíveis. Task pronta; matriz permanece PARCIAL. Nenhum efeito no produto Achegue-se, grant, execução ou replay.
- Checkout e documentação do Forge continuam locais, sem commit/push. Registro canônico será atualizado via Forge MCP sob claim geração 75.

## Rótulo explícito da última apresentação MCP — 2026-11-26 19:44 UTC

- Diagnóstico visual: a navegação manual para Evidências manteve o cursor MCP em Trabalho ao vivo, revisão 28. O comportamento era correto, mas “MCP → ...” podia parecer a tela atualmente aberta.
- No Forge local, o rótulo acessível agora identifica “Última apresentação solicitada pelo Forge MCP” e o status visível “Última solicitação MCP → ...”. A semântica de seguir novas apresentações e a navegação manual permanecem inalteradas. `forge-mcp-live-presentation-ui.test.mjs`: 3/3; `git diff --check` passou.
- Homologação física após reload do renderer no Chrome 1920×1080: árvore acessível e captura confirmaram o rótulo novo. Navegação manual para Evidências mostrou heading, processos e recibos; o status ficou claramente como a última solicitação MCP. O aviso do recibo incerto continuou visível e não houve replay.
- Page canônica atualizada pelo Forge MCP para rev42, SHA-256 `742a6e4d51be98daf0dc8e3bf67c212cb250e40f77eefade3cc1588df845b10e`; memória estável e checkpoint da Task foram atualizados e relidos. Claim geração 76 liberado; Task `ready`, zero Runs.
- Forge MCP permaneceu alpha48, 42 ferramentas/digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`; estado `passive-app`, Owner repository/read/write/process ports indisponíveis. Matriz PARCIAL; receipt histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` segue uncertain, sem replay. Nenhum efeito, grant ou execução no Achegue-se. Alteração e documentação do Forge permanecem locais, sem commit/push.

## Apresentação MCP ponta a ponta no Forge — 2026-11-26 19:49 UTC

- O catálogo alpha48 confirmou o contrato de `forge_project_presentation_set`. Pelo Forge MCP foi solicitado o Workbench da Task existente. Receipt `command_b505856f-acc6-4a38-a217-dd28b87169a1` terminou `succeeded`; `forge_command_get` confirmou revisão 29, `presentationOnly=true`, `taskLeaseGranted=false`, `executionVerified=false` e `foregroundFocusChanged=false`. `project_activity` retornou o mesmo cursor canônico.
- Homologação física no Chrome, 1920×1080: Workbench e Task selecionada visíveis com “Última solicitação MCP → Trabalho ao vivo · Task selecionada · revisão de apresentação 29”. A navegação manual abriu Evidências enquanto o status continuou descrevendo o último destino MCP; recibos e alerta de não reenviar continuaram visíveis. Captura analisada na sessão, sem imagem durável.
- Forge MCP permaneceu `passive-app`, 42 ferramentas/digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`, zero Runs e Owner repository/read/write/process ports indisponíveis. Task `ready`; matriz PARCIAL.
- Page canônica rev43, SHA-256 `07e457bab5d7f20453dbbdaaba2266d61a94906083fef1512215708abd0e78b6`; memória estável e checkpoint foram atualizados pelo Forge MCP. Claim geração 77 será liberada após readback.
- Nenhum arquivo, grant, processo ou execução do Achegue-se foi alterado; receipt histórico incerto preservado sem replay. Alterações locais do Forge sem commit/push.

## Vínculo Page–Task idempotente e releitura física — 26/11/2026

- O catálogo live alpha48 anunciou `forge_project_page_task_link_set` como idempotente, sem lease, execução de Task ou efeito de repositório. Reapliquei pelo Forge MCP o vínculo existente entre a Page canônica e a Task desta missão. Receipt `command_daba85e0-96d1-4db4-b07c-6bc70a15e742` terminou `succeeded`, com `unchanged=true`; `linkedAt=2026-11-24T01:59:20.071Z` foi preservado.
- `forge_command_get` confirmou o receipt; a releitura de `forge_project_page_task_links` retornou um único vínculo do SQLite canônico e `taskExecutionVerified=false`.
- A apresentação da Page pelo Forge MCP gerou receipt `command_6a3ce37a-ddb9-4c07-869b-470e6d3bccbd`, `succeeded`, revisão de apresentação 30, `presentationOnly=true`, sem lease, execução ou mudança de foco. `forge_command_get` confirmou o resultado.
- Inspeção física da janela Forge/Chrome em 1920×1080 mostrou a Page na revisão 43, SHA-256 `07e457bab5d7f20453dbbdaaba2266d61a94906083fef1512215708abd0e78b6`, e a Task relacionada rotulada “referência, não prova de execução”. A ação de reler revisão e vínculos manteve a associação visível.
- A Page foi atualizada por CAS e relida na revisão 44, SHA-256 `6ab33641c9ccc65964332ea0bd32a40b98f22e824bb96f664dc59b03ff7037ab`. Memória estável e checkpoint foram atualizados pelo Forge MCP; claim geração 78 liberado. Task segue `ready`, zero Runs.
- O estado valida reiteração idempotente, receipts/readbacks e apresentação, não execução ou alteração de arquivos. Forge live permanece `passive-app`, com zero Runs e sem Owner ports de repositório/leitura/escrita/processo; matriz PARCIAL. Nenhum arquivo do produto, grant, processo ou Run foi alterado e o comando histórico incerto não foi repetido.

## Releitura da Page rev45 e reconciliação da matriz — 26/11/2026 20:08 UTC

- O MCP confirmou Page rev45, SHA-256 `0bc5770fdb15908564104c31237272ce2939c183c6d18cba2e3a485948bcaddb`. A inspeção física anterior continua válida: Page rev44 na UI, apresentação MCP rev30, vínculo da Task identificado como referência sem prova de execução; o aviso de atualização externa desapareceu após reabrir a Page e não reproduziu um defeito.
- `forge_work_get` confirmou Task `ready`, zero Runs e claim geração 79 `released`. A memória canônica `forge-mcp-live-homologation` contém o mesmo checkpoint e marca efeitos externos como não verificados.
- Reconciliei `forge_project_page_task_link_set` de NÃO TESTADA para PARCIAL: receipt real `command_daba85e0-96d1-4db4-b07c-6bc70a15e742` terminou `succeeded`, `unchanged=true`, preservando `linkedAt`; `command_get` e leitura de vínculos confirmaram o único vínculo persistido. O resultado comprova idempotência e readback, mas não satisfaz todos os critérios de aceitação. Totais: 31 PARCIAL, 11 NÃO TESTADA, 22 BLOQUEADA, 27 NÃO PUBLICADA NESTA EDIÇÃO, 7 NÃO PUBLICADA PELO APP; zero aprovadas.
- Forge MCP selecionado permanece alpha48, 42 ferramentas/digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`, `passive-app`, zero Runs e sem Owner repository/read/write/process ports; um receipt histórico permanece uncertain e não foi repetido. Nenhum efeito no Achegue-se. Esta matriz é documentação local do Forge, ainda sem commit/push.

## Validação do lote local após suíte completa — 26/11/2026 20:32 UTC

- `npm run check` passou (`Lab-owned source syntax OK`) e `git diff --check` passou. `npm test` terminou com exit code 1; não é uma validação verde do checkout. O runner executou os testes, mas várias asserções de lifecycle/UI falharam e uma suíte não carregou `@electron/asar`.
- Reexecução dirigida de cinco arquivos retornou 15 aprovados e 2 falhos. `forge-live-workbench.test.mjs`, `forge-canvas-task-drafts.test.mjs` e testes de `forge-project-development.test.mjs` passaram. `static-html-preview.test.mjs` ainda exige no `orchestrator-ui.mjs` uma chamada a `onArtifactPreviewTask` com o antigo formato de `job`; a função existe apenas como parâmetro e a asserção diverge do código. A intenção funcional ainda precisa ser decidida antes de alterar o teste ou restaurar um callback.
- `worker-preload-bundle.test.mjs` falhou antes dos seus casos porque `esbuild` não está instalado em `apps/forge/product/node_modules`; `packaged-asar-attestation.test.mjs` encontrou a mesma ausência de `@electron/asar`. Ambos são dependências declaradas no package.json. Nenhum lockfile, dependência ou teste foi alterado nesta investigação.
- Branch `dev/forge-canvas-local` e o conjunto de mudanças preexistentes permaneceram intactos. O estado do teste não altera as classificações live da matriz: 31 PARCIAL, 11 NÃO TESTADA, 22 BLOQUEADA, 27 NÃO PUBLICADA NESTA EDIÇÃO e 7 NÃO PUBLICADA PELO APP; zero aprovadas. Forge MCP do Achegue-se segue `passive-app`, sem Owner ports e sem operação no produto.
- Próximo passo técnico: verificar se a prévia de artefatos de Work continua sendo uma capacidade ativa no renderer passivo; alinhar a implementação/teste à arquitetura atual e então rodar os casos dirigidos. Instalar dependências somente em preparação para uma validação que necessite do bundle, sem atualizar package manifests.

## Rota explícita de preview da Task — 2026-11-26 20:45 UTC

- Defeito confirmado no Forge local: `onArtifactPreviewTask` era passado ao renderer, mas seu único acionamento vinha de um callback antigo de revisão de job que não ocorre no fluxo passivo. Entrar no painel Preview não priorizava o artefato verificado da Task selecionada.
- `selectRightPane('preview')` agora consulta `refreshVerifiedWorkSurface(currentTaskId)`, confirma que Preview e Task continuam selecionados após a espera e usa o preview live supervisionado apenas quando o artefato da Task não foi verificado. Removi o parâmetro e o callback sem uso do Orchestrator. Regressões em `static-html-preview.test.mjs` e `interactive-html-preview.test.mjs`: 7/7 aprovadas, incluindo prioridade/fallback; harness legado do histórico de versões foi corrigido para montar o estado `#previewStateCard` e evitar executar handlers de Canvas fora do escopo do caso.
- `npm run check` e `git diff --check` passaram. A suíte completa anterior permanece exit 1, com falhas alheias ainda sem isolamento e dependências locais ausentes (`esbuild`, `@electron/asar`); não a tratei como verde nem instalei pacotes.
- Inspeção física Computer Use em `127.0.0.1:52484`: Workbench reidratado, 30 registros recentes, rascunho `vite.config.ts` salvo na revisão 1 e nenhuma Task selecionada. Canvas manteve o estado fail-closed “Preview indisponível neste escopo”. Task sem Run/artefato e Owner read/write/process indisponíveis; a nova rota de artefato foi validada pelo harness, não por um HTML real na UI. Em seguida, a UI de Pages exibiu e abriu a Page canônica rev47, SHA-256 prefixo `afa7715f72c7`.
- Forge MCP Achegue-se releu catálogo alpha48/42 ferramentas (`e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`), Task `ready`, zero Runs, claim geração 81 liberada após checkpoint, e Page canônica rev47, SHA-256 `afa7715f72c783548f7661ec3494eb7c7ad5048cde3786d2bb654ffb88cf7d1e`. A memória estável foi atualizada e relida. Nenhum arquivo, grant, processo, Run ou conteúdo do produto Achegue-se foi alterado; o receipt histórico uncertain permaneceu sem replay.
- Reafirmação do usuário registrada como regra ativa: OrdaX MCP é opcional para desenvolvimento do Forge; checkout local/outro canal DEV autorizado é válido. Todo trabalho no Achegue-se continua exclusivamente via Forge MCP. Checkout local `dev/forge-canvas-local`, sem commit/push.
- Próximo gate: carregar uma Task com HTML verificável em ambiente Owner autorizado e confirmar prioridade do artefato na UI; não executar produto até existir grant/Task/claim compatíveis.


## Regressões direcionadas e estado live — 2026-11-26 21:34 UTC

- Após instalar as dependências já declaradas pelo lockfile, as 12 suítes afetadas pelas falhas anteriores foram validadas: 112/112 testes aprovados. O grupo inicial isolou um stub obsoleto em `forge-provider-session-readiness.test.mjs`; a correção passou na releitura dedicada, 8/8.
- Os testes agora correspondem ao renderer passivo e às rotas atuais: inicialização independente de line endings, lifecycle sem scheduler, status MCP separado da sessão GPT, histórico vazio condicionado a eventos canônicos, criação rápida sem auto-título e recuperação de shutdown do Core único. A fixture de Owner passou a publicar `origin/main` no repositório temporário; a prova de reinício validou read/write persistidos sem usar o Achegue-se.
- `npm run check` retornou `Lab-owned source syntax OK`; `git diff --check` passou, com apenas avisos Git de conversão LF/CRLF. A suíte completa não foi repetida; não há declaração de suite-wide green.
- Forge local permanece em `dev/forge-canvas-local`, base `4b7887ce3c2b318ebcf86ae646524bf6285971d9`; mudanças preexistentes preservadas, sem commit/push.
- Readback pelo Forge MCP: instância Achegue-se alpha.48, 42 ferramentas, digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`; `passive-app`, zero Runs ativos, um comando histórico uncertain e Owner repository/read/write/process indisponíveis. Task da missão `ready`, sem Runs. Page canônica estava na rev47, SHA-256 `afa7715f72c783548f7661ec3494eb7c7ad5048cde3786d2bb654ffb88cf7d1e` antes deste checkpoint.
- Nenhum arquivo, grant, processo, Run ou estado de produto do Achegue-se foi alterado. O receipt histórico incerto não foi repetido. A matriz permanece 31 PARCIAL, 11 NÃO TESTADA, 22 BLOQUEADA, 27 NÃO PUBLICADA NESTA EDIÇÃO e 7 NÃO PUBLICADA PELO APP; zero aprovadas.
- Limite visual permanece: a rota de Preview por artefato da Task foi coberta pelo harness, mas a UI não tem Task selecionada nem HTML real para confirmação física. Próximo gate: artefato HTML verificável em Task e escopo Owner legítimos; manter o preview fail-closed até essa prova.

## Contratos passivos do provedor e regressão direcionada — 26/11/2026 22:39 UTC

- A suíte completa do checkout local terminou com exit code 1: 1.195 testes, 1.183 aprovados e 8 falhas. As falhas eram asserções estáticas em sete arquivos que ainda exigiam o caminho antigo de envio direto pelo ChatGPT, commits de reply, picker MCP, captura provisional ou vínculo Run/worker. A implementação canônica cria o WebContents do provedor com `allowSend:false`; o estado de MCP é uma inspeção read-only e o handler de stream rejeita mensagens sem worker registrado e Run vinculado.
- Atualizei apenas os contratos de teste obsoletos para validar o limite `passive-app`, preservando os testes unitários das rotinas históricas. Regressão direcionada nos sete arquivos: 54/54 aprovados. Não alterei runtime ou produto nesta correção. A suíte completa não foi repetida após essa atualização somente de testes; não declaro novo resultado suite-wide green.
- `git diff --check` passou, com avisos Git de conversão LF/CRLF em arquivos sujos preexistentes. Checkout Forge `dev/forge-canvas-local`, base `4b7887ce3c2b318ebcf86ae646524bf6285971d9`; alterações existentes preservadas, sem commit/push.
- Forge MCP atualizou a Page canônica por CAS para rev49, SHA-256 `cf01eddefe6d188dd23baf50e24ef4ca693defed72448cf76d14a14985d662a0`, receipt `command_edfb08a5-05b5-4d5e-9bfd-0f568c377883`; readback confirmou o checkpoint. Memória estável relida após update, receipt `command_f9090990-5d02-4fb4-8ad4-1bc166a2ddca`. Progresso persistido, receipt `command_5a9f8d34-9e5d-46c3-a6f9-b50313055268`. Claim geração 83 liberada e relida como `released`, receipt `command_1a379f0a-349a-4b05-969e-1dfb93fd90ce`. Todas as operações MCP terminaram `succeeded`, sem reconciliação.
- Live continua alpha48, catálogo 42, digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`; `passive-app`, zero Runs, um receipt histórico uncertain e sem Owner repository/read/write/process ports. Task `ready`, sem Runs. Matriz: 31 PARCIAL, 11 NÃO TESTADA, 22 BLOQUEADA, 27 NÃO PUBLICADA NESTA EDIÇÃO, 7 NÃO PUBLICADA PELO APP e zero aprovadas.
- Nenhum arquivo, grant, processo, Run ou conteúdo do produto Achegue-se foi alterado; receipt incerto não repetido. Próximo gate: validar Preview na UI com um HTML real vinculado à Task e grant Owner legítimo, mantendo o preview fail-closed até essa evidência.

## Publicação independente da inspeção da casca do Forge — 26/11/2026

- A causa da ausência de `forge_app_ui_inspect` no catálogo live foi localizada em `host-application.mjs`: a edição Achegue-se só publicava o conjunto MCP da edição e instalava o `viewPort.ui` quando existia `editionOwnerRoots`, que depende de checkout local. A inspeção da casca é uma leitura do Host/browser autenticado e não exige root de repositório.
- O Node Host agora mantém `app_ui_inspect` disponível para a edição Achegue-se com sessão Owner confiável, independentemente de checkout; operações de repositório continuam filtradas pelos ports/grants reais. Clique, preenchimento, scroll, captura de pixels e conteúdo do produto seguem fora do catálogo dessa edição.
- `forge-edition-remote-owner.test.mjs` cobre a edição sem checkout: exige a inspeção read-only, nega as demais ferramentas de UI e confirma ausência de ferramentas de leitura/escrita/processo de repositório. Sem uma aba autorizada, a chamada retorna indisponível, sem pixels ou efeito.
- Regressão Node do owner remoto + servidor browser: 16/16 aprovados. `npm run check`: `Lab-owned source syntax OK`. A suíte completa não foi repetida após esta correção focada.
- Inspeção física Computer Use: a janela Chrome “Forge Achegue-se” exibiu a Page canônica rev49; o conteúdo visível e a árvore acessível confirmaram a edição Achegue-se e o mesmo app shell. A janela desktop “OrdaX Forge” está em outro perfil (OrdaX OS), portanto não foi tratada como a instância Achegue-se. A imagem foi analisada na sessão, sem arquivo de captura durável.
- A correção é somente do checkout local `dev/forge-canvas-local`, base `4b7887ce3c2b318ebcf86ae646524bf6285971d9`; sem commit/push ou reinicialização da instância live. Forge MCP continua alpha48, 42 ferramentas, digest `e6994082b331c1cab07629649733237422f6c504d302d54fe70501c26c04c146`; o catálogo live ainda não anuncia `forge_app_ui_inspect` até atualizar o Host. Matriz sem mudança: 31 PARCIAL, 11 NÃO TESTADA, 22 BLOQUEADA, 27 NÃO PUBLICADA NESTA EDIÇÃO, 7 NÃO PUBLICADA PELO APP; zero aprovadas.
- Task da missão segue `ready`, sem Runs; claim geração 84 adquirida para este registro. Nenhum arquivo, grant, processo, Run ou conteúdo do produto Achegue-se foi alterado. Receipt histórico uncertain preservado, sem replay. Próximo gate: validar o catálogo após atualização legítima do Host sem conceder grant; manter o Preview do produto fail-closed até artefato HTML real e escopo Owner autorizado.

### Revisão final do escopo e readbacks — 26/11/2026

- A revisão final restringiu o catálogo de edição sem checkout especificamente a Achegue-se; outras edições preservam a escolha de catálogo anterior. Reexecução após esse ajuste: 16/16 testes, `npm run check` OK e `git diff --check` OK (avisos apenas LF/CRLF).
- Page canônica confirmada na rev51, SHA-256 `766982da83917744349345b35fb551d92d7e085436f3cfca47efdf3add9d2151`, receipt CAS `command_d6132c03-7706-49b6-821d-c9012ba2fd58`; readback confirmou o conteúdo final. Memória estável atualizada/relida, receipt `command_2609679d-4d06-4faf-8e35-89d3aa62e918`; checkpoint da Task atualizado, receipt `command_9e3567a7-c3ed-4521-9384-01f17dfd5409`.
- Claim geração85 liberada e relida como `released`, receipt `command_25f31e24-b933-4196-8bc7-c1a2c34d3ae8`; Task permanece `ready`, zero Runs. Não houve alteração no Achegue-se; instância live não atualizada, operação visual continua ausente no catálogo alpha48 atual.

## Suíte completa e integração pendente na main — 26/11/2026 23:28 UTC

- `npm test` concluiu com exit code 0: **1.195 total, 1.191 aprovados, 0 falhas e 4 skipped**, duração do runner 18m08.8s. Os quatro skips são cenários físicos do Windows condicionados ao Owner/ambiente. `npm run check` e `git diff --check` passaram; os avisos restantes são normalização LF/CRLF em arquivos já alterados.
- Resultado cobre o checkout completo `dev/forge-canvas-local` em HEAD `4b7887ce3c2b318ebcf86ae646524bf6285971d9` mais suas alterações locais, incluindo a publicação independente de `forge_app_ui_inspect` para Achegue-se e sua regressão sem checkout Owner. Não houve teste físico do catálogo atualizado porque o Host conectado não foi reiniciado.
- O branch contém 44 commits além da `main` remota `edcf710868548ba158d574154fa6b16590341634`, além do diff local acumulado. `git fetch origin main` falhou com “Repository not found”; o GitHub MCP read-only confirmou a `main` remota em `edcf710` e acesso administrativo à `ordaxsystems/forge`. Nenhum commit, PR, ref remoto ou branch `main` foi alterado neste checkpoint.
- Forge MCP Achegue-se permanece alpha48, 43 ferramentas, digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`, zero Runs e um receipt histórico uncertain; Owner read/write/process ports indisponíveis. Task `ready`, claim geração87 liberada; Page canônica rev53, SHA-256 `b146835147f354f96a6699682fd531d2bd09383c44a3e9406b91b1df79a728f5`.
- Nenhum arquivo, grant, processo, Run ou conteúdo do produto Achegue-se foi alterado. Receipt uncertain não foi repetido. Próximo gate: preparar a revisão validada como commit de integração baseado na `main` remota atual e verificar a publicação sem sobrescrever refs concorrentes; manter o Host live sem atualização até a mesma revisão ser construída e testada fisicamente.

## Integração validada na main e Host homologado — 27/11/2026 00:07 UTC

- `npm test`: 1.195 testes, 1.191 aprovados, zero falhas e quatro skips condicionais; `npm run check` e `git diff --check` passaram. A suíte cobre o checkout Forge em `dev/forge-canvas-local`, HEAD `4b7887ce3c2b318ebcf86ae646524bf6285971d9` mais o worktree validado.
- O Host Achegue-se foi encerrado por sessão autenticada e reaberto pelo launcher oficial: processo único PID 9916 em `127.0.0.1:58717`, perfil Chrome dedicado preservado. Catálogo alpha48: 43 ferramentas, digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`. `forge_app_ui_inspect` respondeu com `source=forge_browser_renderer_reported`, título `Forge Achegue-se`, viewport 1920×1017, sem valores de input ou pixels nativos; Computer Use confirmou a janela Achegue-se e Pages.
- Forge MCP revalidado após selecionar explicitamente a instância `Forge Achegue-se`: `passive-app`, zero Runs, sem Owner repository/read/write/process ports, um receipt histórico uncertain mantido sem replay. Task geral `ready`, claim geração87 liberada; Page canônica rev53. Nenhum arquivo, grant, processo, Run ou conteúdo do produto Achegue-se foi alterado.
- A decisão do usuário está aplicada: OrdaX MCP é opcional para desenvolver o Forge; checkout local ou outro canal DEV autorizado são válidos. Qualquer trabalho no produto Achegue-se continua exclusivamente pelo Forge MCP.
- A revisão validada foi integrada diretamente na `main` remota: commit `aa857db8825be8c98a43c0de1a1b454c544a1c41`, pai `edcf710868548ba158d574154fa6b16590341634`, árvore `05d8d85e0a691dd7950e7805b443b68f23d22000`. Readback da árvore verificou os 88 caminhos alterados (86 arquivos e 2 exclusões) contra os blobs locais e seus modos. Nenhum PR foi criado.
- Consulta ao GitHub para o commit integrado retornou `statuses=[]` e `workflow_runs=[]`; não há CI externo reportado nesses endpoints. Integração do código-fonte não significa deploy, release nem atualização do Host em produção.
- Próximo ciclo: escolher uma lacuna concreta da matriz Forge MCP, reproduzi-la em ambiente isolado, corrigir no proprietário arquitetural correto e revalidar antes de qualquer operação de produto.

## Renderizador Markdown compartilhado e homologação física — 2026-11-27 00:59:17 UTC

- `forge-markdown-view.mjs` unifica a apresentação Markdown de Pages e Workbench; Pages omite da prévia o heading que já aparece como título. A implementação constrói nós DOM/texto, nunca usa `innerHTML`. Só links HTTP(S) sem credenciais viram âncoras; HTML bruto, URLs inseguras e sintaxe de imagem ficam como texto inerte. A prévia cobre headings, parágrafos, listas, citações, tabelas, código e separadores; o editor mantém o Markdown original.
- Testes dirigidos após a mudança: 4 arquivos, 13/13 aprovados; `npm run check` passou (“Lab-owned source syntax OK”) e `git diff --check` não apontou erro de whitespace. A suíte completa anterior foi 1.195 total / 1.191 aprovados / 0 falhas / 4 skips; não foi repetida neste ciclo.
- Host local reiniciado pelo endpoint autenticado e launcher oficial, preservando o perfil: `127.0.0.1:62694`. A captura Computer Use em 1920×1017 mostrou a Page rev56 com títulos, listas e ênfases legíveis, em vez de blocos de Markdown bruto. Captura analisada na sessão, sem artefato de imagem durável; `forge_app_ui_inspect` confirmou shell e viewport, sem alegar pixels.
- Forge MCP pós-restart: 43 ferramentas, digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`; `passive-app`, zero Runs, um comando histórico `uncertain` preservado, sem ports Owner de repositório/leitura/escrita/processo. Preflight não tem grant, URL de repositório nem leitura autenticada; `executionAuthorized=false`, raiz `forge_edition_repository_root_not_selected`. Nenhum teste de escrita durável ou acesso ao checkout Achegue-se foi feito.
- Código integrado na `main` pelo commit `8e1a7b81a03ce9d21f245d25bda88540b6437d60`; checks de CI acima passaram. Nenhum arquivo, grant, Run, processo ou estado do produto Achegue-se foi alterado; a operação histórica incerta não foi repetida. OrdaX MCP continua opcional para desenvolver o Forge; Achegue-se segue exclusivamente pelo Forge MCP.


## Painéis semânticos reconhecidos pelo inspetor DOM — 2026-11-27 01:30 UTC

- Reproduzi a lacuna em `forge_app_ui_inspect`: o resultado anterior tinha `scrollable=[]`, enquanto a captura física do Workbench mostrava rolagem no feed e no editor. O coletor pesquisava apenas `main/section/aside/nav/div/[role=region]`; os painéis reais são um `ol#forgeLiveNarrationList` e um `textarea#forgeLiveDocumentText`.
- A correção amplia a consulta do coletor a `ol`, `ul`, `pre`, `textarea`, `[role=list]` e `[role=textbox]`, mantendo o limite de 24 resultados e sem retornar valores de campos. A regressão cobre descoberta e rolagem com precondição de estado para lista e textarea.
- Verificação local: `node --test apps/forge/product/test/forge-app-ui-dom.test.mjs` passou 4/4; `npm run check` e `git diff --check` passaram. A suíte completa não foi repetida.
- Após reiniciar o Host pela sessão autenticada e launcher canônico (`127.0.0.1:59075)), Forge MCP voltou online em alpha48, catálogo 43/digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`. A inspeção live listou `forgeLiveNarrationList` (564px, conteúdo 2965px) e `forgeLiveDocumentText` (712px, conteúdo 4970px). A fonte declara `physicalPixelsVerified=false`; a captura Computer Use separada em 1920×1017 confirmou visualmente as barras. `forge_app_ui_inspect` permanece PARCIAL; esta bateria não aprova a ferramenta inteira.
- Nenhum arquivo, grant, Run, processo ou conteúdo do Achegue-se foi alterado; Owner root/grants seguem ausentes e o receipt histórico incerto não foi repetido.

## Filtro de rolagem efetiva no inspetor DOM — 2026-11-27 02:13:29 UTC

- A coleta já encontrava os elementos certos, mas classificava caixas altas com `overflow-y: visible` ou `hidden` como roláveis. O filtro agora mantém o `document.scrollingElement` e exige, nos demais elementos visíveis com conteúdo excedente, `overflowY` igual a `auto`, `scroll` ou `overlay`.
- A regressão cobre feed e textarea realmente roláveis, raiz do documento e falsos candidatos `visible/hidden`; valores dos campos continuam excluídos do resultado.
- Validação local: `node --test apps/forge/product/test/forge-app-ui-dom.test.mjs` passou 4/4; `node apps/forge/product/scripts/check-source.mjs` passou; `git diff --check` passou. A suíte completa não foi repetida.
- Depois do restart autenticado do Host e do launcher oficial, o Forge MCP permaneceu online em alpha48, catálogo 43 e digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`. A inspeção atual (`15cee06d65b879919701129421e645cc26bc654797e5e49625ea86a9ecc53cfc`) reporta `forgeLiveNarrationList` e `forgeLiveDocumentText`; a captura Computer Use em 1920×1017 confirmou visualmente as barras do feed e do editor. O relatório MCP é do renderer e declara `physicalPixelsVerified=false`; a captura é a evidência física separada.
- Estado live: `passive-app`, zero Runs, um comando histórico `uncertain` preservado sem replay; root/grants e portas Owner de repositório/leitura/escrita/processo continuam indisponíveis. Nenhum arquivo, permissão, processo, Run ou conteúdo do Achegue-se foi alterado. `forge_app_ui_inspect` continua PARCIAL, sem homologar a ferramenta inteira.

## Motivos explícitos para indisponibilidade da inspeção do navegador — 2026-11-27

- `inspectBrowserUi()` agora distingue ausência de aba autorizada, múltiplas abas, inspeção já em andamento e Host fechado. `host-application` separa Host indisponível de inspeção sem resultado; o comportamento continua fail-closed e `physicalPixelsVerified` permanece `false`.
- Validação local focada: `node --test apps/forge/product/test/host-browser-server.test.mjs apps/forge/product/test/forge-edition-remote-owner.test.mjs` passou 16/16; `node --check` passou nos quatro arquivos alterados e `git diff --check` não apontou whitespace inválido.
- Homologação live ainda limitada: a instância observada segue alpha.48, catálogo com 43 ferramentas e inspeção bloqueada pela falta de aba autorizada. Estes testes locais não confirmam atualização do app nem pixels físicos.
- Nenhum código ou dado do produto Achegue-se foi alterado neste ciclo.

## Ativação do Host da main e inspeção live — 27/11/2026 04:58 UTC

- Worktree limpo na revisão 551128cb: testes focados do Host e Owner remoto passaram 16/16; npm run check e git diff --check passaram. O checkout sujo original foi preservado.
- O Host anterior (PID 7084, porta 51950) encerrou pelo endpoint de shutdown autenticado. O launcher canônico iniciou o Host da revisão main em 127.0.0.1:51355 e reutilizou o perfil dedicado. Forge MCP reconectou à mesma instância 5441123d-00f8-4707-b67d-6720f0e2ebf7.
- A instância reportou alpha48, catálogo 43/digest d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba, passive-app, zero Runs e sem Owner root/grants/ports. O comando histórico incerto foi consultado e não repetido.
- Após o restart, forge_app_ui_inspect retornou disponível: revisão f404dd85e15f7483, renderer 1920×1017 e dois painéis roláveis. Capturas nativas Chrome em 1920×1080 confirmaram Workbench em duas colunas e a Page 62 aberta; physicalPixelsVerified continua false no relatório MCP, portanto DOM e pixels são provas separadas.
- Page canônica rev62, SHA-256 754adf8daa2c4363f6435ed5be1586a902f665d77778e6026cd07a0205e63984. Apresentação pelo Forge MCP: receipt command_977a6dca-c9c7-40f4-a05d-715189888577 succeeded, revisão 33, presentationOnly=true, sem claim, execução ou mudança de foco.
- Nenhum arquivo, grant, processo, Run ou conteúdo do produto Achegue-se foi alterado.


## Diff do contrato e catálogo live — 2026-11-27 05:28 UTC

- Contrato da revisão `9e2222b860716a78f56f6d45db6da3a1cf64d245`: 98 operações. Catálogo Forge Achegue-se: 43 ferramentas, digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`; 43/43 nomes estão presentes no contrato local, zero live-only e 55 source-only; o catálogo live não expõe `operation`. O diff nominal completo e o estado ferramenta a ferramenta estão em [FORGE-MCP-TOOL-MATRIX.md](FORGE-MCP-TOOL-MATRIX.md).
- Estado global após reconciliação desta edição: 31 PARCIAL, 11 NÃO TESTADA, 23 BLOQUEADA, 26 NÃO PUBLICADA NESTA EDIÇÃO, 7 NÃO PUBLICADA PELO APP; zero APROVADA. Das 43 live: 31 PARCIAL, 11 NÃO TESTADA e 1 BLOQUEADA.
- `forge_project_repositories` respondeu com `forge_edition_repository_root_not_selected` e `executionAuthorized=false`; movida de PARCIAL para BLOQUEADA para a função que o laboratório requer. Não foi tentada leitura/escrita direta de arquivo.
- Descoberta, contexto, repositórios e preflight passaram em chamadas serializadas depois de um lote amplo que retornou `INVALID_ARGUMENT`. Um novo par concorrente `forge_discover`+`forge_project_context` passou. A causa do lote anterior não foi atribuída.
- 14 testes locais focados passaram: multiprojeto MCP 5/5; missões do projeto 2/2; gateway remoto Node 4/4; Owner remoto 3/3. São testes locais de fixture, não aprovação das ferramentas live.
- `project_preflight` expõe elegibilidade da análise local em `blockers`; os gates externos continuam representados separadamente em `repository`, `runtime` e `gates`. A expectativa da fixture confirma essa semântica; não é registrada como defeito.
- Achegue-se permanece `passive-app`, zero Runs, sem raiz/grant/portas Owner. O receipt histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` continua incerto e não foi repetido. Nenhum arquivo, grant, processo ou Run do produto foi alterado.
- A Page dedicada foi criada via Forge MCP, lida de volta, vinculada à Task e apresentada; evidências e recibos estão registrados abaixo.

## Page live da matriz e readback — 2026-11-27 05:45 UTC

- Page criada: `page_1973db4b-1dfd-4e29-b761-d178e8dc4af3`, rev1, SHA-256 `90fe11de7b899080f2a7072d2d518f0354129c1ff557f009392e9e54f27d8e30`; receipt `command_db8c1f12-d657-45cb-b9c2-c8c8714bb36a` succeeded, `source=canonical_forge_sqlite`, `repositoryEffectVerified=false`.
- Vínculo com a Task da missão persistiu por receipt `command_75a10980-c948-445c-af62-c3fc28636ad9`; readback encontrou o link e `taskExecutionVerified=false`.
- Apresentação em Pages persistiu por receipt `command_30318381-d5c0-4d17-80af-501db08241ca`, revisão 34, `presentationOnly=true`, sem lease, execução ou mudança de foco.
- CAS da Page por `forge_project_page_update`: receipt `command_5fe8d245-baca-4c44-b66f-1ee8390f455e` succeeded, `expectedRevision=1`, nova revisão 2, SHA-256 `4b28b97f32faca72a2d58b812fa39803f1ed2869ec1a195aec266727361d1d62`; conteúdo 11.907 caracteres. `forge_project_page_read` retornou o mesmo SHA, `forge_project_pages_list` confirmou duas Pages e a rev2, e `forge_project_page_revisions` retornou duas revisões.
- Uma primeira consulta a `forge_project_page_task_links` sem `projectId` foi rejeitada pela validação de schema; a consulta corrigida com `projectId` e `pageId` passou. Nenhum efeito ocorreu na chamada rejeitada.
- `forge_command_get` confirmou os quatro receipts de create, vínculo, apresentação e update como `succeeded`, sem reconciliação. O inspetor DOM após CAS reportou renderer rev `35e1dd3df5a65744fb3290c54a05a6c90279a655a9051b3db4c03a47b4439094`, título e seção do diff, viewport 1920×1017, sem truncamento; o relatório não prova pixels físicos.
- Estado global: 32 PARCIAL, 10 NÃO TESTADA, 23 BLOQUEADA, 26 NÃO PUBLICADA NESTA EDIÇÃO e 7 NÃO PUBLICADA PELO APP; zero APROVADA. Matriz integral está persistida na Page rev2; os gates restantes continuam listados por ferramenta.

## Reidratação e captura física da matriz — 2026-11-27 05:53 UTC

- A Page da matriz foi atualizada por CAS para rev3; receipt `command_24b575d9-527f-4f64-ba64-4b7008297d75` succeeded, sem reconciliação. `forge_project_page_read` retornou rev3 e SHA-256 `488f8d775a6bfa36b0eb87437c172bcc37cf524a3c987789f7427a8b6c8179ed`, igual ao hash local do conteúdo de 12.324 caracteres.
- `forge_project_pages_list` confirmou 2 Pages e a matriz na rev3; `forge_project_page_revisions` confirmou 3 revisões (1–3).
- Reapresentação por `forge_project_presentation_set`: receipt `command_487bec49-3ec8-41f1-9887-c276c8ea7da1` succeeded, revisão 35, `presentationOnly=true`, sem lease, execução ou foco. `forge_command_get` confirmou esse receipt e o CAS rev3 como succeeded, sem reconciliação.
- Após reapresentar, `forge_app_ui_inspect` passou com renderer hash `deed45f1366511eef90991f2427fc6817f1ceb1aae52489dc10870a022bd3b3d`, viewport 1920×1017, headings da matriz e `truncated=false`. Captura física separada no Chrome em 1920×1080 mostrou Achegue-se / Pages, matriz rev3 e o conteúdo; o campo do relatório MCP `physicalPixelsVerified` permanece false.
- Esta captura resolve a verificação visual desta Page; ainda faltam baterias de inválidos/falhas, restart, persistência após restart e concorrência das operações conforme o gate por ferramenta.

## Publicação da matriz e CI — 2026-11-27 06:00:57 UTC

- A revisão documental foi publicada em `main` pelo commit `c4dbb19b083beffd44697097737e7dfa80a0077c`, filho de `9e2222b860716a78f56f6d45db6da3a1cf64d245`. O readback da branch e dos dois blobs bateu com o conteúdo local.
- O workflow [Forge validation #45948921863](https://github.com/ordaxsystems/forge/actions/runs/45948921863), disparado por esse commit, concluiu com sucesso. Jobs `forge-app`, `forge-git` e `edition-contract` passaram.
- Este commit altera somente a documentação de homologação; não houve mudança em código ou dados do produto Achegue-se.

## Suítes de fixture para operações ainda sem teste live — 2026-11-27 06:13 UTC

- No worktree Forge `codex/forge-live-inspection-20261127`, HEAD `9e2222b860716a78f56f6d45db6da3a1cf64d245`, rodei `node --test apps/forge/product/test/forge-admin-memory-proposal.test.mjs apps/forge/product/test/orchestrator-service.test.mjs apps/forge/product/test/work-plan-integration.test.mjs apps/forge/product/test/forge-edition-owner-read.test.mjs apps/forge/product/test/forge-project-missions.test.mjs`: **79/79 aprovados, zero falhas, zero skips**, duração `228305 ms`, exit code 0.
- As fixtures incluem caminhos de proposta de memória; criação/pausa de coordenador; criação/lote/draft/dependência de Work; associação de repositório; rotação e failover. Elas validam código local com estado isolado; não são chamadas individuais no catálogo do Achegue-se.
- Mantêm-se 32 PARCIAL, 10 NÃO TESTADA, 23 BLOQUEADA, 26 NÃO PUBLICADA NESTA EDIÇÃO e 7 NÃO PUBLICADA PELO APP; zero APROVADA. A classificação das dez operações continua NÃO TESTADA live até haver chamadas MCP individuais e os demais gates.
- Nenhum código foi alterado por esta bateria. Nenhum arquivo, grant, processo, Run ou conteúdo do produto Achegue-se foi alterado.



## Verificação física da janela nativa — 2026-11-27 06:49:19 UTC

- O Computer Use selecionou a janela nativa “OrdaX Forge” (`OrdaX OS`). A árvore de acessibilidade mostrou o painel Visão geral com 1 Task em Revisar, 0 em andamento, 4 repositórios no catálogo e a indicação de que o App acompanha dados persistidos pelo Forge MCP.
- O menu de sistema confirmou a janela não maximizada; `Alt+Space`, `x` maximizou-a e `Alt+Space`, `r` restaurou-a. A captura final voltou à dimensão visual anterior (sem medição exata de pixels) e a árvore AX confirmou o mesmo painel e estado. Isto valida somente maximizar/restaurar a janela, não navegação, editor, Canvas ou execução.
- `getScreenshot()` inicialmente devolveu pixels da aba Chrome Achegue-se apesar da seleção AX de OrdaX Forge. `getAXStateAndScreenshot` forneceu a captura consistente usada para verificar maximização e restauração; a divergência foi atribuída à captura Computer Use, sem inferir defeito no Forge.
- Nenhum código, configuração, Task, permissão ou dado do Achegue-se foi alterado.


## Correção da sobreposição no Workbench responsivo — 2026-11-27

- A inspeção do Workbench real do projeto Achegue-se em viewport estreito reproduziu a sobreposição entre o botão “Registrar na Task” e o editor. A causa estava no fluxo vertical de `.fd-workbench-columns`: o layout mudava para uma coluna, mas mantinha `flex:1`, `height:100%` e a altura mínima do workspace.
- Em `apps/forge/product/desktop/ui.css`, o breakpoint `max-width:1100px` agora usa uma pilha flexível de altura de conteúdo (`flex:0 0 auto`, `display:flex`, `flex-direction:column`, `min-height:0`). `forge-live-workbench.test.mjs` protege esse contrato.
- O teste focado passou: 6/6, sem falhas ou skips. A verificação visual via Computer Use repetiu o fluxo em viewport overrides 390×844 e 768×900. O renderer reportou 433×937 e 853×1000; nos dois tamanhos, o formulário ficou dentro do cartão da conversa, o cartão terminou antes do inspetor e o botão não intersectou a área do editor.
- O Host existente serviu a revisão local corrigida, sem reiniciar ou iniciar outro Core. A apresentação original voltou a Pages, “Seguir GPT” foi restaurado e o viewport temporário foi resetado. O Forge MCP continuou online em Achegue-se alpha48, catálogo 43, digest `d004f366302a0a94e6fa0807938e2b47183aaa065869b0affa1be5f4a4b475ba`.
- Nenhum arquivo, grant, Task, Run, processo ou conteúdo do produto Achegue-se foi alterado. A Page do Forge também não foi escrita neste ciclo: a sessão MCP disponível não forneceu o marcador autêntico de retry GPT exigido pela rota de escrita; o gate não foi contornado. A evidência fica nesta documentação canônica até a rota de registro pelo Forge MCP estar disponível.

## Seleção foreground na inspeção do Node Host — 2026-11-27 08:10 UTC

- A causa observada era a rejeição de toda inspeção quando havia mais de um stream SSE autorizado, mesmo com uma única aba visível e focada. O Host agora envia um desafio por sessão, vincula cada resposta ao clientId/cookie correspondente e só retorna DOM quando exatamente uma sessão informa document.hasFocus() e visibilityState igual a visible. Zero ou múltiplas sessões foreground continuam fail-closed; o fluxo não lê valores de campos, pixels nem muda foco.
- A regressão cobre uma sessão foreground com outra oculta, duas foreground rejeitadas, nenhuma foreground rejeitada, respostas por sessão e Canvas. Validação: node --test test/host-browser-server.test.mjs test/forge-view-mcp.test.mjs — 19/19; npm run check — passou; git diff --check — passou.
- Após reiniciar pelo launcher canônico da edição Achegue-se, o Host serviu o worktree validado (127.0.0.1:55318, sem RepositoryRoot). Forge MCP permaneceu em alpha48, 43 ferramentas, digest b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d. forge_app_ui_inspect voltou disponível na revisão deed45f1366511eef90991f2427fc6817f1ceb1aae52489dc10870a022bd3b3d, viewport 1920×1017, com a Page da matriz visível. Captura Computer Use separada confirmou visualmente a janela e a Page; physicalPixelsVerified=false continua no relatório MCP, portanto são provas distintas.
- A descoberta live segue sem Owner root/grants/ports e sem autorização de execução. O claim da Task retornou forge_mcp_retry_correlation_required; não escrevi progresso/Page nem contornei o marcador. A Page apresentada permaneceu inalterada. O receipt histórico command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e segue uncertain e não foi repetido. Nenhum arquivo, grant, Run ou conteúdo do produto Achegue-se foi alterado.

## Retomada do laboratório Achegue-se — 2026-11-27 08:49 UTC

- O binding persistente deste cliente apontava inicialmente para OrdaX Forge alpha42. `forge_instances_list` confirmou Forge Achegue-se alpha48 online; a seleção explícita mudou somente o binding OAuth deste cliente. Readback de `forge_connection_status`, catálogo e instâncias confirmou alpha48, 43 ferramentas, digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`; OrdaX Forge continua online e não selecionado. OrdaX MCP foi desnecessário para este ciclo.
- A aquisição da Task generation 109 pelo conector autenticado Forge MCP foi registrada no receipt `command_4f53a5e3-5295-4c3c-a1ae-ffc723d151ab`. O alias OAuth dispatcher rejeitou claim sem marcador de correlação autêntico com `forge_mcp_retry_correlation_required`; nenhuma metadata foi forjada nem a operação repetida por esse alias.
- A primeira inspeção com a janela OrdaX foreground falhou fechada em `forge_browser_inspection_no_focused_authorized_tab`. Após ativar a aba Chrome Achegue-se, Forge MCP retornou DOM do renderer 929×981 sem truncamento. A captura Computer Use independente mostrou a Page rev8. `physicalPixelsVerified=false` permaneceu no resultado MCP, portanto a inspeção DOM e a evidência física continuam separadas.
- A Page `page_1973db4b-1dfd-4e29-b761-d178e8dc4af3` avançou por CAS: rev6 (receipt `command_dd332d1d-01ce-473a-afab-3207cb61cf8b`), rev7 corretiva após readback detectar linhas malformadas (receipt `command_a6ec31c5-3fd6-4140-89a3-61730f4049ed`) e rev8 com evidência visual (receipt `command_5a63e8ce-0500-461d-a4c8-ad438500fdad`). Readback final confirmou SHA-256 `1b6b4885e615b3fa3d686c6be85fbf1402c63b7c7180dde749efdca93548cb83`.
- Checkpoint de progress após o registro da rev8 teve receipt `command_669a6f40-2e52-429d-8bc6-2881b0881d05`; handoff confirmou generation 109, lease ativa e checkpoint. O Forge marca `chatIdentityVerified=false` e `externalEffectVerified=false`; o checkpoint não prova execução de produto. O receipt `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` continua uncertain e não foi repetido.
- Nenhum arquivo/conteúdo do produto Achegue-se, grant, GPT Run ou processo foi alterado. Próxima prioridade: continuar a auditoria live com gates de zero/múltiplas sessões e recovery pós-restart, sem classificar ferramentas como aprovadas sem todos os critérios. Contagens permanecem 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA; zero APROVADA.


## Fail-closed live e persistência pós-reload — 2026-11-27 09:06 UTC

- Com OrdaX Forge alpha42 foreground, Forge MCP retornou `forge_browser_inspection_no_focused_authorized_tab` sem expor DOM. Após restaurar foco no Chrome Achegue-se, Forge MCP recuperou a inspeção em viewport 929×981, `truncated=false`; `physicalPixelsVerified=false` permaneceu no relatório.
- Computer Use confirmou fisicamente Page rev10 (SHA prefixo `8e91262d2fa2`) antes do reload. `Ctrl+R` no renderer exibiu a lista Pages em carregamento e depois restaurou a apresentação persistida na Page rev11 (SHA prefixo `fdf4078ec569`). Forge MCP reportou após o reload DOM revision `ab0e9b6610d0ebd5f3d8454bb6abd338aa68a9ba08ec8aab601581e481793cd5`, 929×981, `truncated=false`; o campo físico do MCP continuou false.
- Page atualizada via CAS para rev12, SHA-256 `ef65182e0de6f1b6c23862aa0e9de1b2bb8d09981d885bf93112279134f5116f`; receipt `command_b23ff13a-f88b-4e1f-8e66-dc7d036c6952`, readback exato. O checkpoint de Task generation 109 foi registrado no receipt `command_cbb0e969-dcd7-4b81-b83a-0796a250e035`; handoff confirmou o texto. A lease foi renovada com receipt `command_d75c959f-83bd-41f5-b680-bd4677d8a5b5`.
- O ensaio cobriu mudança de foco, fail-closed, recovery e reload do renderer; não encerrou nem reiniciou o processo Node Host e não criou múltiplas sessões foreground reais. Esses gates permanecem pendentes. Nenhum arquivo/conteúdo do Achegue-se, grant, Run ou processo foi alterado; nenhuma ferramenta promovida a APROVADA.


## Shutdown isolado do Node Host — 2026-11-27 09:33 UTC

- Forge MCP manteve a instância Achegue-se alpha48 online, 43 ferramentas, digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`; não há raiz Owner/grant/porta para o repositório do produto. O receipt `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` continua `uncertain`, consultado sem replay.
- Checkout local de Forge: branch `codex/forge-live-inspection-20261127`, HEAD `9e2222b860716a78f56f6d45db6da3a1cf64d245`, dirty. GitHub MCP confirmou `main` em `0c0cc1483ab37808a3e98fe2aa910fdb6dd38cc2`; os sete arquivos de código inspecionados já coincidem com as fontes de `main` após normalização EOL. O fetch Git local falha por falta de autenticação; não sobrescrevi nem publiquei mudanças do checkout.
- Host ativo observado sem mutação: PID 13212, `start-host.mjs --forge-owner-core --forge-owner-core-approved --forge-edition=acheguese`, listener `127.0.0.1:55318`. `open-edition-ui.ps1` impõe uma única UI por edição e foca a existente. Por isso não abri outra janela no perfil ativo; sessão foreground múltipla real ainda não foi testada.
- Teste físico isolado Windows `physical isolated Windows Node owns OAuth, MCP gateway and SQLite without Electron`, com `ORDAX_FORGE_TEST_OWNER_CUTOVER=1`: **1/1 passou**, zero falhas/skips, 10,2 s. Usou perfil temporário e gateway/credenciais sintéticos; verificou bootstrap, sessão browser, shutdown via sessão autenticada, exit code 0, remoção do lock e persistência do perfil sintético. Não reiniciou o Host ativo, não testou relançamento do mesmo perfil e não cobriu concorrência simultânea.
- Resultado: shutdown isolado aprovado como evidência parcial; restart do Host ativo, reabertura da UI pelo launcher e sessões foreground simultâneas permanecem gates. Nenhuma ferramenta live foi promovida a APROVADA; status continua 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA. Sem alterações ao Achegue-se.


## Restart real do Node Host e recuperação — 2026-11-27 09:53 UTC

- Host anterior (PID 13212, `127.0.0.1:55318`) encerrou via `POST /api/shutdown` autenticado por sessão local: criação de sessão HTTP 200, `projects_list` leu apenas Achegue-se, shutdown HTTP 202, processo/listener antigos desapareceram.
- Launcher canônico iniciou o novo Host. A primeira troca de UI falhou fechado com `forge_edition_stale_ui_close_unconfirmed` porque abas vazias ainda mantinham aberto o perfil Chrome dedicado; após inspecionar e fechar somente aquela janela, uma segunda execução abriu exatamente uma UI no Host novo. PID 15328, `127.0.0.1:57416`.
- Forge MCP reconectou à mesma instância `5441123d-00f8-4707-b67d-6720f0e2ebf7`, alpha48, catálogo 43 e digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`. `forge_app_ui_inspect` passou após restart: DOM revision `ab0e9b6610d0ebd5f3d8454bb6abd338aa68a9ba08ec8aab601581e481793cd5`, viewport 929×981, headings da matriz, `truncated=false`.
- Computer Use verificou fisicamente a UI reaberta em `http://127.0.0.1:57416/`; a Page matriz persistiu em rev16, SHA prefixo `358abd4984a0`, com alpha48 e digest corretos. `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` do MCP foram preservados; screenshot é evidência visual separada.
- Page Forge rev17, SHA-256 `4a715ef4d841dad2d7975a8241d1648e9ecd7588a11de21724752bac9a7cab65`, registra recibos e readbacks. O shutdown isolado anterior passou 1/1. Sem alteração de código, grant ou dado funcional do Achegue-se.
- O restart real e recovery persistente passam; múltiplas sessões foreground simultâneas reais permanecem pendentes. O launcher mantém uma UI por edição; contagens live seguem 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.


## Fail-closed, concorrência isolada e apresentação da Page — 2026-11-27 10:11 UTC

- Com Host reiniciado (PID 15328, listener `127.0.0.1:57416`), a janela OrdaX Forge em foreground produziu `forge_browser_inspection_no_focused_authorized_tab`; nenhum DOM não autorizado foi lido. Ao ativar a janela Chrome Achegue-se, `forge_app_ui_inspect` recuperou a instância alpha48, DOM rev `ab0e9b6610d0ebd5f3d8454bb6abd338aa68a9ba08ec8aab601581e481793cd5`, viewport 929×981, `truncated=false`.
- Teste dirigido local `node --test --test-name-pattern="browser shell inspection is a fresh bounded read tied to one session and one request" apps/forge/product/test/host-browser-server.test.mjs`: **1/1 passou**, zero falhas/skips, exit 0. Fixture do Host aceitou respostas de duas sessões; selecionou a foreground única, recusou escolher entre duas foreground e falhou fechado sem foreground. São sessões simuladas no teste, não janelas Chrome nem clientes live simultâneos.
- `forge_project_presentation_set` com `taskId` opcional retornou `INVALID_ARGUMENT`; `forge_action_status` confirmou a chamada como `failed`, sem efeito. A chamada subsequente sem `taskId` succeeded no receipt `command_e9b5b41a-53d8-46fc-817a-05f7a7e89d2d`, revisão de apresentação 36, `presentationOnly=true`, `executionVerified=false`, `foregroundFocusChanged=false`. Após reload, captura Computer Use mostrou Pages e a matriz Page rev19/hash `6148d439124a`; MCP confirmou DOM rev `ab0e9b…`, sem truncamento. Flags `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` não foram promovidos.
- Page canônica atual: rev20, SHA-256 `8a41d0b303b5ddb972ab1f6acfd88379dca2de80f4df14ba260251eae7ff06b5`, readback confirmado pelo Forge MCP. Restart e recuperação após restart passam; concorrência live independente permanece pendente. Contagens: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA. Nenhuma alteração em arquivo, grant, processo, Run ou dado funcional do Achegue-se.


## Cliente live em background e bateria de readback — 2026-11-27 11:06 UTC

- O cliente Chrome isolado abriu `/api/session` e `/api/events` no Host ativo (PID 15328, `127.0.0.1:57416`); ambas as respostas foram HTTP 200. O cliente reportou `visible=true` e o valor nativo de `document.hasFocus()` permaneceu `false`. Com esse cliente adicional aberto, a inspeção pelo Forge MCP falhou fechado com `forge_browser_inspection_multiple_authorized_tabs` e não retornou DOM. Restaurado o valor nativo, a inspeção autorizada recuperou o DOM revision `888360e93f6dcc492c2dd8335aac9ba70103f2936e2937ecb0baf02638e2d28a`, viewport 929×981, `truncated=false`.
- Esse resultado valida o bloqueio seguro quando há mais de um cliente registrado e recuperação após sua retirada. Não demonstra duas janelas físicas simultaneamente em foco; `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` continuam inalterados. A linha da ferramenta fica PARCIAL.
- Regressão local `node --test apps/forge/product/test/host-browser-server.test.mjs apps/forge/product/test/forge-live-workbench.test.mjs`: **19/19 passou**, zero falhas/skips, exit code 0. A checagem de sintaxe suportada, `npm run check --prefix apps/forge/product`, também passou. O repositório local contém divergência histórica, então a publicação documental foi preparada sobre a `main` remota; o PR não leva alterações de código-fonte.
- Forge MCP retornou 25 revisões da Page canônica, inclusive a rev25 com SHA-256 `c0db7ae4aebe6fab40178777c198999212dde3151d68ef209ea0aa938f86e36`; ID de Page inválido retornou `INVALID_ARGUMENT`. `forge_project_page_task_links` confirmou um único vínculo Page↔Task e `taskExecutionVerified=false`; enviar `pageId` e `taskId` juntos foi rejeitado como `INVALID_ARGUMENT`. A Page rev25 foi relida, o checkpoint de Task e a memória estável foram registrados e o claim geração 117 foi liberado.
- Sem alteração de arquivo funcional do Achegue-se, grant, Run ou processo. O receipt histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` segue `uncertain` e não foi repetido. Nenhuma ferramenta foi promovida a APROVADA.


## Homologação física de Pages e maximização — 2026-11-27 11:24 UTC

- A janela única Chrome `Forge Achegue-se`, servida pelo Host `127.0.0.1:57416`, mostrou Pages e a Page canônica rev26 (SHA-256 `2eef9cd310ac9a90d2226e06ddad93ec17f83236d1830e15954c464a6ff1f8bd`). No estado restaurado, a captura Computer Use mediu 931×1013; o conteúdo permaneceu em uma coluna rolável, sem overflow horizontal visível.
- O botão UI “Reler revisão e vínculos” foi acionado como operação read-only. O aviso “Atualizada por outra conversa” desapareceu e a mesma Page rev26 continuou visível.
- Maximizar pela barra de título ampliou a janela para 1920×1040. Navegação, conteúdo e controles seguiram visíveis; a Page permaneceu legível. Restaurar voltou exatamente a 931×1013 e conservou a Page rev26. Não foram alterados o conteúdo de Achegue-se, arquivos, grants, Runs ou processos.
- Após restaurar, Forge MCP `forge_app_ui_inspect` reportou renderer revision `ab0e9b6610d0ebd5f3d8454bb6abd338aa68a9ba08ec8aab601581e481793cd5`, viewport 929×981, `truncated=false`, headings Pages, 14 controles e um painel rolável. É leitura DOM separada da captura física; `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` continuam falsos.
- A inspeção, releitura e maximize/restore passaram neste estado. Isso não comprova duas janelas físicas simultaneamente em foco nem recuperação após desconexão. A matriz permanece em 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA e zero APROVADA.


## Navegação física Tarefas↔Pages e readback da rev29 — 2026-11-27 11:35 UTC

- Em Computer Use, a sidebar percorreu `Pages → Tarefas → Pages` na janela `Forge Achegue-se` de 931×1013. A tela Tarefas exibiu uma única Task, “Evolução contínua do Achegue-se pelo GPT e Forge MCP”, com estado `ready`, claim liberada e o checkpoint do PR #49; nenhuma Task foi iniciada ou alterada.
- A lista Pages exibiu duas entradas. Depois do CAS da matriz para rev29, a tela atualizou automaticamente para rev29, SHA prefixo `273a76ccca8f`, sem aviso de revisão desatualizada. O botão “Atualizar Pages” preservou as duas entradas e os mesmos valores.
- O readback independente de `forge_project_pages_list` retornou os mesmos dois IDs, títulos, revisões e hashes: matriz Page `page_1973db4b-1dfd-4e29-b761-d178e8dc4af3`, rev29, SHA-256 `273a76ccca8f532cb41f4059c9bbf03c875132e9caa542a65b40cae288e491ce`; Page de integração `page_527250ce-b197-4921-8033-c3497523d03e`, rev62, SHA-256 `754adf8daa2c4363f6435ed5be1586a902f665d77778e6026cd07a0205e63984`. Page read e revisions confirmaram a rev29 e o mesmo hash.
- Forge MCP `forge_app_ui_inspect` reportou o renderer da lista `a53f180b4d2ea80bc1f4f0a1030a26df3d1056c8ea8667679b07d54e889c156e`, viewport 929×981, `truncated=false`, 17 controles e zero painéis roláveis. A evidência DOM é distinta da captura física; `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` continuam.
- A leitura cruzada confirma Pages↔Tarefas na UI e consistência da lista UI↔MCP neste estado. Nenhum arquivo, conteúdo funcional, grant, Run ou processo do Achegue-se foi alterado.


## Fail-closed ao minimizar a janela e recuperação — 2026-11-27 12:00 UTC

- A janela Chrome existente “Forge Achegue-se” (`127.0.0.1:57416/`) foi verificada fisicamente no viewport 931×1013; Pages mostrava duas entradas. Antes do ensaio, a matriz estava na rev31, SHA prefixo `ad9523dba149`, e a Page de integração na rev62.
- Ao minimizar a única janela dedicada, `forge_app_ui_inspect` retornou `available=false`, `reason=forge_browser_inspection_no_focused_authorized_tab` e nenhum DOM. A recuperação ocorreu ao restaurar a mesma janela com Alt+Tab, sem reiniciar o Host. A árvore de acessibilidade voltou a exibir Pages; a inspeção via Forge MCP recuperou `source=forge_browser_renderer_reported`, DOM revision `a53f180b4d2ea80bc1f4f0a1030a26df3d1056c8ea8667679b07d54e889c156e`, viewport 929×981, 17 controles, três headings e zero painéis roláveis.
- Os flags do relatório MCP `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` permanecem falsos. Este ensaio valida o fail-closed quando não há renderer visível/focado e a recuperação após restaurar a janela; não valida duas janelas simultaneamente em foco nem aprova a ferramenta inteira.
- A Page matriz foi atualizada por CAS via Forge MCP da rev31 para rev32. Receipt `command_fc9465a6-bd55-4c0d-a8e6-ba64d1b4f77c` succeeded sem reconciliação; readback confirmou SHA-256 `90376119fee98013cd704b81d1daba3998a1d532cf5f517c39ae5faf1f56ba51`. A captura física posterior (931×1013) exibiu rev32 com SHA prefixo `90376119fee9` e a Page de integração rev62. `forge_project_pages_list` retornou as mesmas duas IDs/revisões/hashes; `forge_project_page_revisions` retornou 32 revisões e a rev32 corrente.
- A memória estável e o checkpoint da Task foram atualizados pelo Forge MCP; receipts `command_e1ee70d2-235b-4f3d-bd2b-e705451c3095` e `command_c8e63dc0-f5e1-4f37-96ae-3066dce97214` succeeded e foram relidos. Claim generation 122 foi liberada (receipt `command_21e4c69f-0dba-4983-ad8b-fabe1f4cd197`); Task segue `ready`.
- Ctrl+T no app mode abriu uma janela auxiliar Chrome “Nova guia”, fechada no mesmo ensaio; não houve segundo Host. Nenhum arquivo funcional, grant, Run, processo ou conteúdo do Achegue-se foi alterado. `forge_app_ui_inspect` permanece PARCIAL; distribuição: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.

## Recovery após reload do renderer e persistência da Page — 2026-11-27 12:14 UTC

- A janela Chrome existente “Forge Achegue-se” recebeu Ctrl+R. A primeira observação física mostrou o estado de carregamento; após estabilização, Pages voltou a exibir a matriz rev32, SHA prefixo `90376119fee9`, em viewport 931×1013. Não foi criado outro Host nem janela.
- Forge MCP `forge_app_ui_inspect` recuperou `source=forge_browser_renderer_reported`, renderer revision `ab0e9b6610d0ebd5f3d8454bb6abd338aa68a9ba08ec8aab601581e481793cd5`, viewport 929×981, `truncated=false`, 14 controles e um painel rolável. Computer Use e DOM MCP são evidências distintas; `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` permanecem.
- `forge_project_page_read` e `forge_project_pages_list` confirmaram a matriz Page `page_1973db4b-1dfd-4e29-b761-d178e8dc4af3` em rev32/SHA-256 `90376119fee98013cd704b81d1daba3998a1d532cf5f517c39ae5faf1f56ba51`, com a Page de integração ainda em rev62/SHA-256 `754adf8daa2c4363f6435ed5be1586a902f665d77778e6026cd07a0205e63984`.
- CAS Forge MCP rev32→33 succeeded sem reconciliação no receipt `command_c3b1bf67-57ae-4dcc-b986-1ef15116f092`; readback conferiu SHA-256 `bf40951eb6b5f1a807f61da552cc230100b7b82f8667e490a2d9880358307acd`. A tela física após o CAS mostrou rev33 e o prefixo SHA correspondente.
- Memória estável e checkpoint generation 124 foram atualizados pelos receipts `command_04905a93-8aae-4927-8b20-8e87441a6639` e `command_e1c00706-2854-475e-be07-dd5531c67e64`; ambos foram relidos sem reconciliação. Claim liberada no receipt `command_9696272f-3302-40ae-8663-78ffcfacda3c`; handoff confirmou Task `ready`, claim `released` e generation 124.
- Este ensaio reiniciou apenas o renderer de browser, não o processo Node Host. Confirma recovery do renderer e persistência no Forge Store; não satisfaz restart do Host nem concorrência física real e não eleva ferramenta a APROVADA. Matriz: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA. Nenhum arquivo, grant, Run, processo ou dado funcional do Achegue-se foi alterado.


## Gate Owner, grants ausentes e receipt incerto — 2026-11-27 12:43 UTC

- A instância Forge MCP Achegue-se alpha48 continua com 43 ferramentas e digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`. A Task tem `washingtonmsdj/acheguese` associado, mas `executionAuthorized=false` e `filesystemAccessGranted=false.
- `forge_project_preflight` registrou `urlRegistered=false`, `authenticatedRead=unavailable`, `runtime.grantVerified=false` e zero Runs. `forge_project_repositories` retornou `forge_edition_repository_root_not_selected`, catálogo vazio e sem verificação de origin/main. A associação do Task é metadado e não autoridade de filesystem.
- O único comando incerto é `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` (`repository_process_start`, atualizado em 23/11 às 08:39:49 UTC). `forge_command_get` confirmou `uncertain`, `requiresReconciliation=true`, reason `forge_repository_process_outcome_uncertain`, efeito não verificado. Foi lido sem replay; nenhuma execução ou parada foi tentada.
- Testes locais/isolados: Owner bindings 12/12, Owner restart 1/1, Owner UI contract 2/2, repository read port 24/24; Host browser 13/13, live workbench 6/6; `npm run check` OK. As fixtures cobriram grants exatos, revogação, expirados, claims e processos. Não substituem autorização nem homologação live.
- O UI contract confirma que a raiz é criada/revogada pelo seletor nativo do Owner e que READ, WRITE e PROCESS são grants separados. Por regra de segurança do Owner, nenhum grant foi criado nesta rodada. A ferramenta de catálogo permanece BLOQUEADA e o total live não mudou: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.
- Page matriz do Achegue-se, atualizada somente pelo Forge MCP, está na rev35, SHA-256 `475a5c5eb0e0520b853505f6deb19d2e81a1224768972e5358421ca980ddae7c`; a memória operacional também foi atualizada e relida. Nenhum arquivo funcional, grant, Run, processo ou conteúdo do Achegue-se foi alterado.

## Diagnóstico seguro de erros na listagem Pages — 2026-11-27 13:35 UTC

- A causa raiz foi a allowlist `SAFE_WORKFLOW_REJECTION` não incluir dois códigos fixos já emitidos pela validação da listagem. O adaptador convertia as falhas em rejeição genérica, ocultando o motivo útil em `forge_action_status`.
- `orchestrator-mcp.mjs` agora apresenta `forge_page_cursor_invalid` e `forge_page_query_invalid` com instruções de recuperação limitadas e sem ecoar cursor ou consulta. O teste correspondente confirma o esquema de rejeição, `requiresReconciliation=false`, ausência de eco e ausência de criação de Run/mensagem.
- Validação sobre os arquivos publicados na branch: teste novo 1/1; `forge-project-pages-search.test.mjs` 3/3 (inclui paginação por 137 Pages); `orchestrator-service.test.mjs` 52/52; `npm run check` e `git diff --check` passaram. Fixtures locais não equivalem à aprovação de ferramenta live.
- Após reiniciar o Node Host autenticadamente e reabri-lo pelo launcher oficial, PID 15644 serviu a UI em `127.0.0.1:60821`. Forge MCP reconectou à mesma instância Achegue-se alpha48, com 43 ferramentas e digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`. A UI física mostrou Pages, matriz rev36 (SHA prefixo `f1aaa3c5ad84`) e o digest; forge_action_status separadamente reportou DOM renderer. Os flags de pixels/nativos do relatório MCP não foram promovidos.
- Os requests live de cursor inválido (`fa58a9c7-8f91-411d-a943-4435bdcd7de2`) e consulta inválida (`eae710db-7ffd-41bb-b77b-847c222dd7a7`) continuam com erro externo genérico do wrapper; a leitura de cada receipt por `forge_action_status` retornou respectivamente `forge_page_cursor_invalid` e `forge_page_query_invalid`, ambas sem reconciliação requerida. Não houve replay.
- `forge_project_pages_list` preservou duas Pages depois do restart (matriz rev36; Integração e Validação rev62, SHA-256 `754adf8daa2c4363f6435ed5be1586a902f665d77778e6026cd07a0205e63984`). Uma tentativa CAS anterior de atualizar a Page rev62 foi recusada pelo gateway; não foi repetida. Nenhum arquivo funcional, grant, Run, processo ou conteúdo funcional do Achegue-se foi alterado.
- A ferramenta permanece PARCIAL. A matriz continua em 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA e zero APROVADA; faltam outros gates de erro, autoridade, persistência, UI e concorrência conforme aplicável. O checkout de trabalho preservou nove alterações preexistentes, fora dos dois arquivos de código publicados nesta branch.


## Diagnósticos seguros de argumentos e CAS em Pages — 2026-11-27 14:13 UTC

- Causa corrigida: o adaptador transformava códigos fixos do serviço em erro genérico e não oferecia recuperação para entradas fora do schema. Agora mapeia `orchestrator_invalid_input`, título/conteúdo inválido, conflito CAS, atualização sem mudança e estado de vínculo não confirmado, sem ecoar dados de entrada.
- Homologação isolada: suíte completa `orchestrator-service` 53/53; busca/paginação Pages 3/3; `npm run check` OK. O fixture verifica limites, controle, UTF-8 acima de 64 KiB, revisão obsoleta, no-op e readback não confirmado. Falhas de escrita continuam exigindo reconciliação.
- Main: PR #55 integrada no commit `d9e90ef232d992c8bc1586e90cd326d48f623aaa`; workflow final #192 (`46013480399`) passou `forge-app`, `forge-git` e `edition-contract` (3/3).
- Verificação física: a UI Host em `127.0.0.1:60821` mostrou a área Pages e a matriz rev36; catálogo Forge MCP: 43 ferramentas, digest `b22875c2…`. Uma aba antiga em `51355` estava desconectada e foi desconsiderada.
- Sem mutações no Achegue-se neste ciclo: nenhuma Page, grant, Run ou processo alterado; o único recibo `uncertain` já existente permaneceu sem replay. O status da ferramenta segue PARCIAL e os totais ficam 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA e zero APROVADA.


## Classificação de reconciliação em rejeições de Page — 2026-11-27 14:21 UTC

- `orchestrator_invalid_input`, título/conteúdo inválido, CAS obsoleta e atualização sem mudança são identificados como rejeições pré-escrita (`requiresReconciliation=false`).
- Se o UPDATE não confirma nenhuma linha, o serviço emite `forge_page_update_unverified`; assim, resultado de escrita potencialmente incerto mantém `requiresReconciliation=true`, como o caso de vínculo não confirmado.
- Evidência local: regressão MCP direcionada 1/1, Pages search 3/3, `npm run check` e `git diff --check` passaram; o fixture força UPDATE sem resultado e verifica a revisão persistida inalterada. A suíte completa `orchestrator-service` 53/53 passou no checkpoint anterior, antes desta extensão.
- Nenhuma escrita foi chamada no Achegue-se. Recibo `uncertain` já existente não foi repetido; matriz e totais permanecem 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.


## Workbench: superfície selecionada primeiro em viewport restrito — 2026-11-27 21:42 UTC

- **Deficiência observada no Forge Achegue-se:** a janela Chrome real, em viewport físico 931×1013, mostrava o Editor selecionado abaixo do painel “Atividade do GPT”; a superfície em uso ficava fora da primeira tela. A Task tinha um documento compartilhado salvo (`vite.config.ts`, revisão 1), sem solicitação pendente.
- **Correção no Forge:** `apps/forge/product/desktop/ui.css` define ordem responsiva para o Workbench empilhado (até 1100px): o Inspector, que contém a aba selecionada Editor/Canvas/Evidências, vem antes da conversa/atividade. No layout largo, a composição lado a lado permanece.
- **Regressões locais:** `forge-live-workbench.test.mjs` e `forge-workbench-narration.test.mjs`, **12/12**; `npm run check --prefix apps/forge/product` retornou `Lab-owned source syntax OK`; `git diff --check` passou.
- **Prova física:** recarreguei o Host existente, naveguei para Trabalho ao vivo e capturei novamente a janela em 931×1013. O Editor e o arquivo salvo apareceram antes da Atividade; o feed permaneceu acessível abaixo. Nenhum texto foi enviado e nenhum arquivo ou dado funcional do Achegue-se foi alterado. Esta captura é evidência física separada das flags `physicalPixelsVerified`/`nativeWindowStateVerified` do inspector MCP.
- **Forge MCP:** instância Achegue-se alpha48, catálogo 43/digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`; zero Runs. Task `task_03d8978f-848d-4b70-8f37-c02b2a4c205d` permaneceu `ready`; claim generation 150 receipt `command_9794ce24-f1bb-4392-bd7d-457c506ad5a5`. A Page matriz `page_1973db4b-1dfd-4e29-b761-d178e8dc4af3` foi atualizada e relida em rev43/SHA `c49a0e45646770458348bc769b3eb8b8d033014a419f41e6c6ac5a55182644b1`; as memórias estáveis e o checkpoint foram atualizados pelos receipts `command_87c2a525-5fd1-45b3-9836-1c9a0f7bc772`, `command_e581ebdb-3dc7-4dc3-b26f-40c547984fdc` e `command_e3335a4c-dcca-4b4f-9c2e-9c94ccb3613e`.
- A raiz/repository Owner e as portas READ/WRITE/PROCESS continuam indisponíveis (`executionAuthorized=false`). O receipt histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` continua `uncertain` e não foi repetido. A classificação live permanece **32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA**. Código Forge segue na branch candidata; publicação do PR, CI e integração estão pendentes.


## Limite UTF-8 em atualização de Page — 2026-11-27 21:53 UTC

- Pelo Forge MCP, `forge_project_page_update` recebeu conteúdo acima de 64 KiB UTF-8 na Page matriz rev43. O receipt `ef876983-ac8a-43d0-9e0f-2ee01bba83f5` rejeitou com `forge_page_content_invalid` e `requiresReconciliation=false`; `forge_action_status` confirmou a rejeição. Readback permaneceu rev43/SHA `c49a0e45646770458348bc769b3eb8b8d033014a419f41e6c6ac5a55182644b1`, sem alteração.
- A revisão local confirmou que a UI já apresenta o teto de 64 KiB e valida tamanho UTF-8 antes de salvar; nenhuma lacuna de produção foi encontrada. Ampliei o fixture MCP de `orchestrator-service` para testar também atualização oversized e confirmar que revisão/conteúdo permanecem intactos. O estado live da matriz não muda: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.


## Encaminhamento seguro de erros em Pages list — 2026-11-28 00:59 UTC

- Base de `main`: PR #79 integrada em `c290ae7d83bb925cc793db46678b1bb9aad01376`; a rejeição `forge_page_unavailable` já era encaminhada diretamente pelo gateway.
- Novo gap: cursor inválido e consulta com nove termos produziam `forge_action_rejected` na chamada live, enquanto `forge_action_status` preservava os motivos específicos. A allowlist de rejeições sem efeito agora inclui `forge_page_cursor_invalid` e `forge_page_query_invalid`; o teste do gateway verifica ambos os códigos, recuperação segura, `requiresReconciliation=false` e Pages sem alteração.
- Regressão reproduzida antes do patch; após o patch, gateway + busca/paginação + Pages passaram **11/11**. `npm run check` e `git diff --check` passaram.
- O Host Achegue-se anterior (PID 13792) foi encerrado por sessão HTTP autenticada e a build candidata foi aberta pelo launcher canônico em `fix/pages-list-safe-diagnostics` (Host PID 4120, porta 63917). Forge MCP permaneceu na instância `5441123d-00f8-4707-b67d-6720f0e2eb7f`, alpha48, catálogo 43, digest `1fd1a9f06dc6ec643b7308433d6634ab864c1a354175ed2e628f2a19d3b74247`; a inspeção UI mostrou “Forge Achegue-se”.
- Pelo Forge MCP, cursor inválido retornou `forge_page_cursor_invalid` (request `efb08a71-b700-44d1-a8f3-2a351489dc01`) e nove termos retornaram `forge_page_query_invalid` (request `41783a1c-efec-4dc8-a024-f54b5deb85cf`). Os dois status confirmaram recovery fixo e `requiresReconciliation=false`. As quatro Pages continuaram inalteradas: continuidade rev14/SHA `5a9c4d08…`, matriz rev44/`c95bef0a…`, auditoria rev14/`6b189346…`, integração rev62/`754adf8d…`.
- Task `task_03d8978f-848d-4b70-8f37-c02b2a4c205d` segue `ready`, zero Runs; claim gen162. `forge_project_pages_list` continua PARCIAL e os totais permanecem 32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA. Código/teste/docs ainda aguardam commit, PR e validação remota.


## Cursor vinculado à consulta e paginação live — 2026-11-28 01:19 UTC

- Após PR #80, `main` está em `f88bb258dc807f40ba1935ad193f1a5fe9686103`; Forge MCP Achegue-se segue alpha48/43, digest `1fd1a9f06dc6ec643b7308433d6634ab864c1a354175ed2e628f2a19d3b74247`.
- Read-only com `limit=1` percorreu quatro Pages em três continuações, sem duplicatas; a lista independente coincidiu nos IDs, revisões e SHA-256. Cursor real da busca vazia reutilizado com `query=Integração` retornou `forge_page_cursor_invalid` (request `76ab3bc9-d616-4387-a406-b9c8f4f2e692`); `forge_action_status` confirmou recovery fixo e `requiresReconciliation=false`.
- Sem mutação de conteúdo funcional. Page de continuidade rev17/SHA `85a406c4edfeaf2ce9040988bafab306d5b146db233eacd41fb09a2b8e3a93df`; matriz rev48/SHA `a45da6d1c907927889d6446b8759082d0d311b3dc0352e494c535bf1dc1814c3`; auditoria rev14 e Integração rev62.
- Task `task_03d8978f-848d-4b70-8f37-c02b2a4c205d` ready, zero Runs, claim gen163. `forge_project_pages_list` continua PARCIAL; totais 32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA. Projeto vazio, concorrência e outros cenários de falha/restart continuam pendentes.


## Cursor estável durante edição concorrente e integração do PR #82 — 2026-11-28 02:00 UTC

- **Defeito reproduzido:** em SQLite temporário, `limit=1` sobre cinco Pages retornou quatro depois que uma Page ainda não lida foi editada. O cursor usava `updated_at`, então a edição movia a linha para antes do limite já percorrido.
- **Correção:** `forge_project_pages_list` agora usa `created_at DESC, id ASC`, chave de cursor imutável para edições. O formato interno do cursor passou para v2, mantém vínculo ao projeto/consulta e o índice anterior é migrado. Cursores v1 recebem `forge_page_cursor_invalid` e recovery para reiniciar a listagem.
- **Validação local:** suite combinada Pages + gateway remoto + orquestrador **68/68**; após asserções finais em fixtures, quatro testes focados (projeto vazio, edição em andamento, cursor legado/FTS e migração de índice) passaram. `npm run check` e `git diff --check` passaram.
- **PR #82:** candidata `9312278031a2d06336094ade99645a919a6df254`, PR [#82](https://github.com/ordaxsystems/forge/pull/82), squash-merged normalmente em `main` no commit `1d272450762812ad9d4442045651a071efe912a1`. Main local/origin ficaram limpas; a árvore `apps/forge/product` é `67c06a45786d5b3be113279e5a9b30dd785c334c` tanto no commit integrado quanto no Host candidato, então não houve restart adicional.
- **Homologação live:** após restart canônico do Host candidato, Forge MCP manteve a instância Achegue-se `5441123d-00f8-4707-b67d-6720f2e0eb7f`, online alpha48/43, digest `1fd1a9f06dc6ec643b7308433d6634ab864c1a354175ed2e628f2a19d3b74247`. Cursor v2 percorreu quatro Pages em quatro chamadas, sem duplicatas; `forge_project_pages_list(limit=20)` coincidiu em IDs, revisões e SHA-256.
- Cursor v1 sintético foi rejeitado diretamente como `forge_page_cursor_invalid`; request `4993968f-1206-4f45-b2b9-b5fecdcc1a02`. `forge_action_status` confirmou recovery “Restart the listing without a cursor” e `requiresReconciliation=false`. Computer Use confirmou visualmente a UI Forge Achegue-se e a lista de quatro Pages após restart.
- GitHub Actions run `46095542521` falhou nos três jobs sem iniciar steps nem logs; não houve resultado remoto, rerun ou mudança de billing. Merge normal, sem bypass. Nenhuma Page funcional, arquivo, grant ou Run do Achegue-se foi criada ou alterada.
- Readback Forge MCP: continuidade rev19/SHA `951fe6f6337028824daad4e2019ac2510336f33ecb2f1b717b8c08f5eafcc7cf`; matriz rev51/SHA `edc541cd9b4e9d4399ba068c535208f9fab81e224de37d1ee85e3612417cd4c6`; auditoria rev14/SHA `6b189346858e6094a575ae8f2b447acc62e41a9553658a0a44e676e91455dfb3`; integração rev62/SHA `754adf8daa2c4363f6435ed5be1586a902f665d77778e6026cd07a0205e63984`. Memória estável atualizada e relida; Task `ready`, zero Runs, claim gen164 liberada.
- A classificação permanece **32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA**. `forge_project_pages_list` segue PARCIAL até concorrência segura em projeto isolado real e gates adicionais de falha/restart. Nenhum conteúdo do Achegue-se foi usado para criar um cenário artificial.


## Diagnóstico seguro de projeto e buscas Pages — 2026-11-28 02:35 UTC

- A reprodução local mostrou o caminho exato: `orchestrator_mcp` devolvia `orchestrator_project_unavailable` com recuperação fixa, mas o gateway convertia esse código seguro em `forge_action_rejected`. A allowlist compartilhada passou a encaminhar o código; PR [#84](https://github.com/ordaxsystems/forge/pull/84) foi squash-merged normalmente em `main` no commit `a1a679908d83af21612a3fadd8e3d4ee2687a781`.
- A regressão MCP focal passou **1/1**, o arquivo completo de gateway remoto passou **4/4**, `npm run check --prefix apps/forge/product` e `git diff --check` passaram. GitHub Actions run `46098739497` falhou nos três jobs antes de qualquer step; não houve execução de testes remotos nem mudança de billing.
- O Host foi encerrado por sessão same-origin autenticada após verificar `projects_list` = Achegue-se em `127.0.0.1:64042` e reaberto pelo launcher canônico a partir do branch candidato em `127.0.0.1:59493`. Forge MCP continuou na instância Achegue-se `5441123d-00f8-4707-b67d-6720f2e0eb7f`, alpha48/43. O tree `apps/forge/product` em main e candidato coincide em `3bef1071b946aa35b3e9b7bc96ec2599911c2960`; nenhum restart adicional após o merge foi necessário.
- Read-only live: a busca válida `Forge` retornou as quatro Pages na mesma ordem da lista canônica, com IDs/revisões/SHA iguais; um termo válido único sem match retornou zero e `hasMore=false`. A consulta `*` retornou `forge_page_query_invalid`; `forge_action_status` confirmou recuperação para limpar consulta e `requiresReconciliation=false`.
- A sonda read-only de projeto inexistente (`c07fcedb-3dfc-4c3c-b6e0-770dfa0e2f60`) continua retornando `INVALID_ARGUMENT`, e `forge_action_status` ainda é genérico. Não há evidência live suficiente para atribuir causa ou declarar homologado o código específico nessa fronteira; manter PARCIAL. Antes/depois, as quatro Pages permaneceram nos mesmos IDs/revisões/SHA: continuidade rev23/SHA `7d96071d14ef5d9cd020b7fd26b4a82e7bbf8796cc86ca5de02d4031099d925b`; auditoria rev14/SHA `6b189346858e6094a575ae8f2b447acc62e41a9553658a0a44e676e91455dfb3`; matriz rev51/SHA `edc541cd9b4e9d4399ba068c535208f9fab81e224de37d1ee85e3612417cd4c6`; integração rev62/SHA `754adf8daa2c4363f6435ed5be1586a902f665d77778e6026cd07a0205e63984`.
- A Page de continuidade pelo Forge MCP está rev24/SHA `57de317072420f7ee268d918b593c4e08c81f8f90c6b017ad9ed7794a9e035c8`; memória `forge-mcp-live-homologation` e progresso da Task foram atualizados e lidos pelo fluxo canônico. Task `ready`, zero Runs, claim gen168. Matriz global segue **32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA**. Nenhum conteúdo funcional do Achegue-se foi alterado.


## Rejeição segura na leitura de revisões — 2026-11-28 02:42 UTC

- Via Forge MCP, `forge_project_page_revisions` recebeu um ID válido mas inexistente. A resposta imediata foi `forge_page_unavailable`/transport `INVALID_ARGUMENT`; `forge_action_status` para request `23c4845b-b708-4051-b1cf-f3e290d700ee` confirmou `error_code=forge_page_unavailable`, recuperação fixa para conferir a identidade em `forge_project_pages_list` e `requiresReconciliation=false`.
- A listagem independente antes/depois manteve os mesmos quatro IDs, revisões e hashes. A Page de continuidade está rev26/SHA `317b1efb9962d0e2524ee6024694cd8d91b0963ed7504f73d5b1c053c5f74470`; auditoria rev14, matriz rev51 e integração rev62 permaneceram intactas. Nenhuma escrita ou dado funcional foi alterado.
- Este resultado valida somente a rejeição de ID ausente na leitura de revisões. Limites de histórico, persistência pós-restart, concorrência e falhas adicionais seguem pendentes; `forge_project_page_revisions` permanece PARCIAL e os totais globais não mudam: **32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA**.

## Validação da revisão main local — 2026-11-30

- O checkout foi alinhado à `main` em `4b1a290875e7e1c12b00c1be56cd4b6e14aacb3c`, igual a `origin/main` no início desta validação. O repositório ficou com um worktree canônico; três históricos locais foram preservados em tags de arquivo. Esta operação não fez push nem publicou uma release.
- O Node Host foi iniciado pelo launcher oficial a partir desta `main`, na edição Achegue-se. O processo supervisionado serviu `http://127.0.0.1:51793/`; a rota raiz respondeu HTTP 200 e o título foi `Forge Achegue-se`. A evidência é HTTP/Host; não houve captura visual física nem inspeção de aba autorizada nesta sessão.
- Validação local na revisão `4b1a290`: `npm run test:host` passou 17/17; `node --test --test-timeout=180000 test/forge-node-remote-gateway.test.mjs` passou 5/5; `npm run check` retornou `Lab-owned source syntax OK`. Não houve execução de CI remoto nesta rodada.
- Readback Forge MCP: um único projeto Achegue-se, zero Runs ativos, uma operação histórica `uncertain`, execução autônoma desativada. O catálogo live não anunciou `repository_file_write`; anunciou `repository_document_open`, `repository_document_apply` e `repository_document_save`. Isso registra a projeção observada, não concede grants nem certifica escrita física.
- Nenhuma Page, Task, grant ou arquivo funcional do produto Achegue-se foi alterado nesta validação. O receipt histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` permaneceu sem replay. A UI não foi promovida a homologada por ausência de inspeção visual autorizada.

## Launcher de edição unificado — 2026-11-30

- O launcher da edição agora inicia `scripts/start-host.mjs` com `product` como diretório de trabalho e identifica somente essa forma canônica. O caminho alternativo `product/scripts/start-host.mjs` foi removido do launcher; o pacote raiz ainda delega ao mesmo arquivo de produto pelo contexto de execução próprio, sem manter uma segunda implementação do Host.
- O teste `forge-live-workbench.test.mjs` ganhou uma trava contra a reintrodução do caminho alternativo. A suíte direcionada passou **7/7**; `npm run check` passou; o parser PowerShell validou o launcher.
- Homologação local real: `Get-ForgeEditionHostProcesses` encontrou somente o PID `15032`; `Find-ForgeEditionHost` resolveu `http://127.0.0.1:51793`; executar `open-edition-ui.ps1 -NoHostStart` retornou `FORGE_EDITION_UI_REUSED` para essa origem, sem iniciar novo Host.
- A rota raiz permaneceu HTTP 200. Não houve push, release, alteração funcional do Achegue-se nem replay do receipt histórico incerto.
