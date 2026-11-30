# Forge MCP — matriz das ferramentas publicadas

- Snapshot live: **2026-11-28 04:11 UTC**
- Instância: **Forge Achegue-se** (`5441123d-00f8-4707-b67d-6720f0e2eb7f`)
- **0.2.0-alpha.48** · catálogo: **43 ferramentas** · digest: `1fd1a9f06dc6ec643b7308433d6634ab864c1a354175ed2e628f2a19d3b74247`
Contrato local inspecionado: `apps/forge/product/src/forge-contract.mjs`; `main` `4b1a290875e7e1c12b00c1be56cd4b6e14aacb3c` (PR #87).

## Snapshot live atualizado — 2026-11-28 04:11 UTC

- PR #87 está integrada em main `4b1a290875e7e1c12b00c1be56cd4b6e14aacb3c`. Gateway focal 5/5, três arquivos dirigidos 12/12, `npm run check` passou; duas suítes que antes não carregaram por dependências ausentes passaram 7/7 após instalar dependências sem editar manifests. A execução integral inicial reportou 1.199 pass, 4 skip e 2 arquivos sem carregar. Actions 46104393787 falhou em três jobs sem steps, checks ou logs; não houve teste remoto.
- Forge MCP permanece na instância Achegue-se `5441123d-00f8-4707-b67d-6720f2e0eb7f`, alpha48, catálogo 43/digest `1fd1a9f06dc6ec643b7308433d6634ab864c1a354175ed2e628f2a19d3b74247`. `forge_status`: `passive-app`, zero Runs ativos, uma operação histórica `uncertain`, portas Owner indisponíveis.
- A matriz live do Forge é Page rev52/SHA `768e317106d08acaf67e256731ace502a7c0746c2f4107cbc0648d517b4a0333`; conteúdo compactado de 64.917 para 14.696 bytes. A rev51 permanece imutável no histórico. Counts continuam 32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA.
- Page de continuidade `page_43a26b04-fbbf-46b6-9a3a-86d30494bf8f` está em rev34/SHA `5cf0e740335c178916f6a83367510e09225f6a622aa18fce855bbee1b3bbe1d2`; contém recibos detalhados de Page–Task e leitura de Work. Task `task_03d8978f-848d-4b70-8f37-c02b2a4c205d` permanece `ready`, zero Runs, sem despacho.

## Cursor de Pages estável durante edição concorrente — 2026-11-28 02:00 UTC

- No fixture isolado, a reprodução antes da correção retornava quatro de cinco Pages: editar uma Page não lida mudava `updated_at`, movia-a para antes do cursor e a omitia.
- PR [#82](https://github.com/ordaxsystems/forge/pull/82) usa ordenação imutável `created_at DESC, id ASC`, cursor interno v2 vinculado ao projeto e consulta, e migra o índice para a nova ordem. Cursores v1 em trânsito recebem rejeição segura e instrução para reiniciar a listagem.
- Suite combinada Pages + gateway + orquestrador: **68/68**. Após asserções finais do fixture, quatro verificações direcionadas de projeto vazio, edição durante paginação, cursor legado/FTS e migração de índice passaram. `npm run check` e `git diff --check` passaram.
- A candidata `9312278` carregou o Host pelo launcher canônico. Forge MCP percorreu as quatro Pages em quatro chamadas, sem duplicatas; a leitura independente coincidiu nos IDs, revisões e SHA-256. Computer Use confirmou o Forge Achegue-se e as quatro linhas na interface.
- Cursor v1 sintético retornou `forge_page_cursor_invalid` (request `4993968f-1206-4f45-b2b9-b5fecdcc1a02`); `forge_action_status` confirmou recovery fixo e `requiresReconciliation=false`.
- PR #82 foi squash-merged normalmente em `main` `1d27245`; a árvore `apps/forge/product` coincide com a candidata, sem restart adicional. Actions run `46095542521` falhou nos três jobs sem steps/logs, então não houve resultado remoto. Nenhum dado funcional do Achegue-se foi alterado.
- A ferramenta permanece **PARCIAL**: a concorrência foi verificada em fixture isolada; a matriz global é 32 PARCIAL / 10 NÃO TESTADA / 1 BLOQUEADA / 0 APROVADA.

## Reteste live de Pages list — 2026-11-28 00:59 UTC

- Após restart pelo launcher canônico, Forge MCP manteve a instância Achegue-se alpha48, catálogo 43 e digest `1fd1a9f06dc6ec643b7308433d6634ab864c1a354175ed2e628f2a19d3b74247`.
- Cursor inválido retornou `forge_page_cursor_invalid` diretamente (request `efb08a71-b700-44d1-a8f3-2a351489dc01`); query de nove termos retornou `forge_page_query_invalid` (request `41783a1c-efec-4dc8-a024-f54b5deb85cf`). Os dois receipts confirmaram recovery fixo e `requiresReconciliation=false`.
- As sondas não alteraram Pages; continuidade/matriz foram atualizadas por CAS para registrar a evidência. Auditoria permaneceu rev14 e Integração rev62. Task ready, zero Runs; a ferramenta segue PARCIAL.

## Cursor vinculado à consulta e paginação live — 2026-11-28 01:19 UTC

- Em `main` `f88bb258dc807f40ba1935ad193f1a5fe9686103`, o Forge MCP paginou as quatro Pages com `limit=1`: três continuações, sem IDs duplicados, e `hasMore=false` ao final. Readback independente confirmou os mesmos IDs, revisões e SHA-256.
- Cursor válido da consulta vazia, reutilizado com `query=Integração`, retornou diretamente `forge_page_cursor_invalid` (request `76ab3bc9-d616-4387-a406-b9c8f4f2e692`). `forge_action_status` confirmou recovery fixo e `requiresReconciliation=false`.
- Nenhum conteúdo funcional mudou; apenas Pages de continuidade/matriz foram atualizadas por CAS. Task ready/0 Runs. A ferramenta segue PARCIAL; projeto vazio, concorrência e cenários adicionais permanecem pendentes.

## Releitura live e gates atuais — 2026-11-27 21:42 UTC

- As 26 ferramentas read-only publicadas foram chamadas individualmente, em série, pela conexão OAuth vinculada. Todas retornaram respostas; 25 produziram leitura disponível e `forge_project_repositories` informou `available=false`, motivo `forge_edition_repository_root_not_selected`. As leituras cobriram status/projeto/DOM, preflight e contexto, Pages/revisões/vínculos, drafts/eventos, memória/handoff/atividade, coordenador/continuidade, repositório atribuído à Task, lista/plano/detalhe/mensagens e o receipt histórico. É evidência de disponibilidade e readback para este digest, não homologação integral.
- Probes de identidade inexistente, mas válida no schema, produziram receipts de rejeição sem efeito: `forge_project_page_read` → `forge_page_unavailable` (`request_id` `05c6b4e9-5775-46de-975c-beb84f7c46e0`) e `forge_work_get` → `orchestrator_work_unavailable` (`request_id` `45a4e018-8b1a-4024-8603-09e7d15e9a34`). `forge_action_status` confirmou `requiresReconciliation=false`; a camada externa retornou envelope genérico `forge_action_rejected`, enquanto o receipt manteve o motivo tipado.
- O claim da Task foi adquirido pela chamada Forge MCP vinculada, geração 150, receipt `command_9794ce24-f1bb-4392-bd7d-457c506ad5a5`; `forge_work_get` confirmou Task `ready`, claim ocupado e zero Runs. Page matriz atualizada/relida em rev43, SHA `c49a0e45646770458348bc769b3eb8b8d033014a419f41e6c6ac5a55182644b1`; memórias e progresso registrados por receipts no histórico Forge MCP. Root de repositório e portas Owner continuam indisponíveis. O receipt histórico de processo segue `uncertain`, sem replay.
- Computer Use verificou o Workbench físico em 931×1013: antes, Editor selecionado vinha abaixo da Atividade; após ajuste responsivo local e reload, Inspector/Editor apareceu primeiro e o feed permaneceu abaixo. `vite.config.ts` rev1 segue salvo; zero solicitação pendente e nenhum dado funcional alterado. Regressões focadas 12/12, `check-source` e `git diff --check` aprovados; a branch candidata ainda não foi publicada e PR/CI permanecem pendentes. A contagem de homologação MCP permanece 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.

## Comparação catálogo ↔ contrato local — 2026-11-27 21:25 UTC

- O contrato canônico no commit `9cce9907fee75ad5498933c27e04b17649ce93da` contém 98 operações únicas. O catálogo atual contém 43 nomes únicos; todos existem na projeção local e não há nome extra publicado. As outras 55 operações não estão no catálogo desta edição.
- Comparei por nome e igualdade estrutural as 43 `inputSchema`, `description` e `annotations` do catálogo live com `ORCHESTRATOR_TOOLS`: 43/43 correspondem, sem divergências. O digest live permaneceu `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`.
- Esta verificação confirma paridade do contrato e projeção da edição. Não testa execução funcional, persistência, autoridade, falha/recuperação ou interface; não altera estados de homologação.

## Resultado do diff fonte ↔ live

- A projeção local contém 98 operações; o catálogo da instância anuncia 43.
- Os nomes das 43 ferramentas publicadas estão presentes na projeção local; o catálogo live não expõe um campo `operation`, então a comparação verificável aqui é nominal. Não há ferramentas extras live.
- 55 operações da projeção local não aparecem no catálogo desta instância: `forge_app_view_status`, `forge_app_view_capture`, `forge_app_ui_click`, `forge_app_ui_fill`, `forge_app_ui_scroll`, `forge_project_view_capture`, `forge_project_view_probe`, `forge_project_view_live_inspect`, `forge_project_view_live_click`, `forge_project_view_live_fill`, `forge_repository_inspect`, `forge_repository_files_list`, `forge_repository_file_read`, `forge_repository_git_status`, `forge_repository_git_diff`, `forge_repository_git_log`, `forge_repository_git_branches`, `forge_repository_process_start`, `forge_repository_process_status`, `forge_repository_process_logs`, `forge_repository_process_list`, `forge_repository_process_stop`, `forge_repository_file_write`, `forge_repository_document_open`, `forge_repository_document_apply`, `forge_repository_document_save`, `forge_ordax_devices`, `forge_ordax_native_session_open`, `forge_ordax_repository_probe`, `forge_ordax_execution_preflight`, `forge_project_files_status`, `forge_project_development_status`, `forge_project_worktree_prepare`, `forge_project_worktree_review`, `forge_project_worktree_verify`, `forge_project_worktree_integrate`, `forge_work_accept`, `forge_project_command_run`, `forge_project_files_list`, `forge_project_file_read`, `forge_project_file_write`, `forge_repository_observe`, `forge_workspace_status`, `forge_workspace_snapshot`, `forge_workspace_bind`, `forge_project_create`, `forge_project_quick_create`, `forge_project_auto_title`, `forge_mission_create`, `forge_project_rename`, `forge_project_delete`, `forge_project_observation_set`, `forge_project_repository_set`, `forge_autonomous_dialogue_status`, `forge_proposals_list`.
- A diferença é tratada como projeção/capacidade da edição, não como defeito de transporte. O inventário histórico de 98 operações e suas classificações permanece em [FORGE-MCP-HOMOLOGATION.md](FORGE-MCP-HOMOLOGATION.md).
- Status live neste snapshot: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA; nenhuma APROVADA. A matriz histórica classifica separadamente as outras 55 operações fora do catálogo live.

## Critério de homologação

- **APROVADA** exige chamada live individual, contrato válido e inválido, limite de autoridade, falha/recuperação, recibo e readback, persistência, UI, restart e concorrência conforme aplicável.
- **PARCIAL** significa chamada live e resultado observados; ainda falta pelo menos um desses gates.
- **BLOQUEADA** significa que a ferramenta respondeu com uma pré-condição externa ausente que impede a função pretendida.
- **NÃO TESTADA** significa que não há chamada live individual registrada nesta revisão.
- Um resultado de fixture local não aprova uma ferramenta live. DOM do Forge MCP e pixels físicos são evidências separadas.
- O campo `blockers` de `forge_project_preflight` representa impedimentos à elegibilidade da análise local registrada; a indisponibilidade externa aparece separadamente em `repository`, `runtime` e `gates`.

## Matriz live de 43 ferramentas

| Ferramenta | Estado | Evidência observada | Próximo gate |
|---|---|---|---|
| `forge_status` | PARCIAL | `passive-app`; 0 activeRuns; 1 comando histórico uncertain; transporte `forge_mcp_only`; portas Owner de repositório/leitura/escrita/processo indisponíveis; execução autônoma desativada | Validar restart, entradas inválidas e reconciliação sem repetir o receipt incerto |
| `forge_projects_list` | PARCIAL | Um projeto acessível: Achegue-se | Exercitar falha e mudança de escopo |
| `forge_app_ui_inspect` | PARCIAL | MCP DOM `forge_browser_renderer_reported`, viewport 1920×1017; Computer Use físico mostrou Forge Achegue-se e Page continuidade rev34; após reler, badge de atualização externa sumiu. Flags MCP `physicalPixelsVerified=false` e `nativeWindowStateVerified=false` permanecem; evidências separadas. | Validar concorrência física de sessões reais e manter PARCIAL |
| `forge_project_preflight` | PARCIAL | 12:29 UTC: `urlRegistered=false`, `authenticatedRead=unavailable`, `runtime.grantVerified=false`, zero Runs; `blockers=[]` refere-se somente à elegibilidade de análise | Revalidar após raiz/grant Owner e cobrir inválidos/falhas |
| `forge_discover` | PARCIAL | Escopo Achegue-se lido; chamada concorrente em par com context passou | Exercitar entradas inválidas e restart |
| `forge_project_context` | PARCIAL | Projeto e capacidades lidos; nenhuma porta Owner disponível | Exercitar estados de erro e restart |
| `forge_project_repositories` | BLOQUEADA | 12:29 UTC: `forge_edition_repository_root_not_selected`, catálogo vazio, `checkedOrigin=false`, `mainCommitVerified=false`, `executionAuthorized=false`, `externalGrantsVerified=false` | Somente Owner seleciona a raiz autorizada; depois validar grants reais |
| `forge_project_pages_list` | PARCIAL | Main `a1a6799`: cursor v2 por `created_at`; fixtures vazia, edição durante paginação e migração passaram. Live após restart: query `Forge` encontrou as quatro Pages e coincidiu com a lista canônica; termo válido único sem match retornou zero; query `*` → `forge_page_query_invalid`, recovery fixa, `requiresReconciliation=false`. ID de projeto inexistente ainda resulta em `INVALID_ARGUMENT`/status genérico; causa live não confirmada. | Manter PARCIAL; diagnóstico live para ID de projeto fora de escopo, concorrência em projeto isolado e falhas/restart adicionais pendentes. |
| `forge_project_page_read` | PARCIAL | Readback Forge MCP da Page continuidade rev34/SHA `5cf0e740335c178916f6a83367510e09225f6a622aa18fce855bbee1b3bbe1d2`; conteúdo atual conferido. | IDs inválidos no próprio read, falha/recuperação e restart |
| `forge_project_page_revisions` | PARCIAL | Read-only live: ID de Page válido mas ausente retornou `forge_page_unavailable` via `forge_action_status`, recovery fixa e `requiresReconciliation=false`; lista independente preservou IDs/revisões/SHA. Histórico anterior: 33 revisões, rev33 SHA-256 `bf40951eb6b5f1a807f61da552cc230100b7b82f8667e490a2d9880358307acd`. | Limites do histórico, persistência após restart e falhas de leitura |
| `forge_project_page_task_links` | PARCIAL | Sem seletor → `forge_page_link_selector_required`; pageId válido lista 1 vínculo; taskId válido lista as 4 Pages (`hasMore=false`); Page ausente → `forge_page_unavailable`; Task ausente → `forge_page_task_unavailable`. Rejeições com `requiresReconciliation=false`; `taskExecutionVerified=false`. | Estado sem vínculo requer Page isolada; não remover vínculos reais |
| `forge_project_page_task_link_set` | PARCIAL | Receipt idempotente de vínculo já existente | Desvincular/revincular em dado isolado e recuperar falha |
| `forge_project_page_create` | PARCIAL | Receipt `command_db8c1f12-d657-45cb-b9c2-c8c8714bb36a` succeeded; Page `page_1973db4b-1dfd-4e29-b761-d178e8dc4af3`, rev1, SHA-256 `90fe11de7b899080f2a7072d2d518f0354129c1ff557f009392e9e54f27d8e30`, readback confirmado | Entrada inválida, falha/recuperação, persistência após restart e concorrência |
| `forge_project_page_update` | PARCIAL | CAS na Page continuidade avançou rev31→34; cada gravação foi relida. Rev34/SHA `5cf0e740335c178916f6a83367510e09225f6a622aa18fce855bbee1b3bbe1d2`. | CAS conflitante, conteúdo inválido, falha/recuperação e restart |
| `forge_project_presentation_set` | PARCIAL | Receipt succeeded, revisão de apresentação 33, `presentationOnly=true` | Falha/reidratação e confirmação física pós-restart |
| `forge_repository_document_list` | PARCIAL | Cinco rascunhos persistidos no Forge Store, todos `dirty=false` | Autoridade de repo real e UI de documento |
| `forge_repository_document_snapshot` | PARCIAL | Snapshot SQLite canônico de `vite.config.ts`, revisão 1, `filesystemEffectVerified=false` | Snapshot de arquivo real com Owner autorizado |
| `forge_repository_document_events` | PARCIAL | Um evento do documento no Store | Eventos de escrita real, inválida e falha |
| `forge_project_memory` | PARCIAL | Memória canônica lida e chave estável `forge-mcp-live-homologation` atualizada/readback; 4.367 caracteres no último checkpoint. | Cobrir memória vazia, paginação e múltiplas chaves |
| `forge_project_memory_propose` | NÃO TESTADA | Sem chamada live individual | Proposta isolada, aceite/rejeição e readback |
| `forge_project_administrator_snapshot` | PARCIAL | Snapshot SQLite: uma Task | Dados vazios, erro e persistência |
| `forge_project_handoff` | PARCIAL | Handoff da Task/coordenador lido | Handoff com blockers e estado de erro |
| `forge_project_activity` | PARCIAL | Feed de atividade lido | Paginação, filtros e cursor inválido |
| `forge_orchestrators_list` | PARCIAL | Um coordenador em estado ready | Escopo vazio e paginação |
| `forge_orchestrator_create` | NÃO TESTADA | Sem chamada live individual | Criar em projeto sandbox e verificar persistência |
| `forge_orchestrator_pause` | NÃO TESTADA | Sem chamada live individual | Pausar/retomar em sandbox e verificar concorrência |
| `forge_continuity_status` | PARCIAL | Continuidade disabled lida | Cobrir coordenador inválido, receipts e restart |
| `forge_work_claim` | PARCIAL | Claims gen174–177 adquiridas e liberadas pelo Forge MCP; Task permaneceu `ready`, zero Runs. | Concorrência de claim, token inválido e restart |
| `forge_work_progress` | PARCIAL | Checkpoints gen174–177 persistidos e relidos; sem efeito externo verificado; Task ready, zero Runs. | Token/generation inválidos, conflito e readback |
| `forge_work_memory_set` | PARCIAL | Memória estável compactada e relida, gen176–177; `externalEffectVerified=false`. | Chave nova, claim expirado e recovery |
| `forge_work_repositories` | PARCIAL | Readback confirmou `washingtonmsdj/acheguese` como assignment metadata-only; `executionAuthorized=false`, `filesystemAccessGranted=false` | Grant Owner independente; metadata não autoriza execução |
| `forge_work_repositories_set` | NÃO TESTADA | Sem chamada live individual | Associar repositório sandbox e confirmar readback |
| `forge_work_create` | NÃO TESTADA | Sem chamada live individual | Criar Work isolado e verificar plano/lista |
| `forge_work_batch_create` | NÃO TESTADA | Sem chamada live individual | Lote atômico em projeto sandbox e rollback |
| `forge_work_draft_set` | NÃO TESTADA | Sem chamada live individual | CAS de draft e readback em Task descartável |
| `forge_work_dependency_set` | NÃO TESTADA | Sem chamada live individual | Dependência válida/ciclo em projeto sandbox |
| `forge_work_list` | PARCIAL | Projeto lista a Task `ready`, zero Runs; filtro por `orchestratorId` inexistente retornou `works=[]`. | Projeto vazio e identidade de projeto inválida |
| `forge_work_plan` | PARCIAL | Um candidato pendente no plano | Plano vazio, limite e concorrência |
| `forge_work_get` | PARCIAL | Task válida `ready`/0 Runs; Task inexistente request `1d43e307-47b2-4a2e-8bee-6238564d9265` → `orchestrator_work_unavailable`, recovery `forge_work_list`, `requiresReconciliation=false`. | Histórico e restart |
| `forge_work_messages` | PARCIAL | Task válida: 0 mensagens, `has_more=false`; Task inexistente request `fb78f8ca-e221-4a3c-8705-e0e00b6c751c` → `orchestrator_work_unavailable`, recovery `forge_work_list`, `requiresReconciliation=false`. | Cursor/paginação quando houver mensagens e restart |
| `forge_conversation_rotate` | NÃO TESTADA | Sem chamada live individual | Rotação em Task sandbox e readback |
| `forge_work_failover_prepare` | NÃO TESTADA | Sem chamada live individual | Preparação sem dispatch e verificação de receipt |
| `forge_command_get` | PARCIAL | Releu sem replay `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e`: `repository_process_start` continua `uncertain`, `requiresReconciliation=true`, efeito externo não verificado | Preservar sem replay; reconciliar quando process port autorizado estiver disponível |

## Registro do snapshot anterior — 2026-11-27 05:28 UTC

- As leituras de descoberta, contexto, repositórios e preflight falharam com `INVALID_ARGUMENT` quando chamadas em um lote amplo; repetidas serialmente, passaram. Um novo par concorrente de `forge_discover` + `forge_project_context` passou em 2026-11-27 05:28 UTC. A causa do resultado anterior segue sem atribuição; não declarar defeito nem repetir receipt incerto.
- O único projeto continua sem raiz Owner, URL autenticada, grants ou portas de leitura/escrita/processo. `forge_repository_document_*` é dado canônico do Forge Store, não prova efeito em filesystem.
- O receipt `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` continua `uncertain`; não foi repetido.
- Testes locais dirigidos desta revisão: 14/14 passaram em `forge-multiproject-mcp.test.mjs` (5), `forge-project-missions.test.mjs` (2), `forge-node-remote-gateway.test.mjs` (4), `forge-edition-remote-owner.test.mjs` (3). São fixtures/testes locais, não aprovação das 43 ferramentas live.
- Nenhum arquivo, grant, Run, processo ou estado de produto do Achegue-se foi alterado neste snapshot. Page dedicada criada, vinculada à Task e apresentada; o corpo integral da matriz está publicado por CAS, e a revisão do repositório acompanha este registro.

## Registro desta Page no Forge

- Page `page_1973db4b-1dfd-4e29-b761-d178e8dc4af3`: criação rev1 SHA `90fe11de7b899080f2a7072d2d518f0354129c1ff557f009392e9e54f27d8e30`, receipt `command_db8c1f12-d657-45cb-b9c2-c8c8714bb36a`; CAS update rev2 SHA `4b28b97f32faca72a2d58b812fa39803f1ed2869ec1a195aec266727361d1d62`, receipt `command_5fe8d245-baca-4c44-b66f-1ee8390f455e`. Ambos succeeded e foram relidos.
- Vínculo Page↔Task receipt `command_75a10980-c948-445c-af62-c3fc28636ad9` succeeded; readback confirmou `taskExecutionVerified=false`.
- Apresentação em Pages receipt `command_30318381-d5c0-4d17-80af-501db08241ca` succeeded na revisão 34, `presentationOnly=true`, sem execução/foco.
- `forge_app_ui_inspect` após o CAS reportou renderer rev `35e1dd3df5a65744fb3290c54a05a6c90279a655a9051b3db4c03a47b4439094`, DOM com título e seção de diff, viewport 1920×1017, sem truncamento; `physicalPixelsVerified=false` e sem captura física nova desta Page.
- A consulta de vínculos sem `projectId` foi rejeitada por schema; repetir com `projectId` e `pageId` passou. A chamada rejeitada não produziu efeito.

## Resultado local de fixture — 2026-11-27 06:13 UTC

- Cinco suítes locais no worktree Forge, HEAD `9e2222b860716a78f56f6d45db6da3a1cf64d245`: 79/79 aprovados, zero falhas/skips, exit code 0 (228305 ms). Os casos incluem proposta de memória, coordenadores, Work create/batch/draft/dependencies, associação de repositório, rotação e failover.
- Isto é cobertura de fixture, não teste live. Os status das 43 ferramentas permanecem 32 PARCIAL, 10 NÃO TESTADA e 1 BLOQUEADA; nenhuma aprovada. A instância continua sem raiz/grant/Owner para testes destrutivos ou persistentes em sandbox.


## Atualização live — 2026-11-27 08:49 UTC

- Readback autenticado do binding e do catálogo confirmou Forge Achegue-se alpha48, 43 ferramentas, digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`; OrdaX Forge alpha42 permanece online e não selecionado. A troca de seleção alterou somente o binding deste cliente.
- Claim da Task generation 109 foi obtida pelo conector autenticado Forge MCP (receipt `command_4f53a5e3-5295-4c3c-a1ae-ffc723d151ab`). Checkpoint após Page rev8 (receipt `command_669a6f40-2e52-429d-8bc6-2881b0881d05`) teve status succeeded e readback no handoff confirmou heartbeat e texto; identidade do chat não é verificada pelo Forge.
- Inspeção DOM falhou fechada quando a janela não autorizada estava foreground e voltou após foco na aba Achegue-se. Captura física Computer Use confirma rev8 de forma separada. O campo MCP `physicalPixelsVerified=false` é preservado; DOM MCP não é apresentado como prova de pixels.
- A Page da matriz está em rev8, SHA-256 `1b6b4885e615b3fa3d686c6be85fbf1402c63b7c7180dde749efdca93548cb83`; rev6 foi corrigida após readback e rev7 verificada antes do registro visual final na rev8. Contagens de homologação mantidas: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA; zero APROVADA.
- O alias dispatcher sem correlação de retry autenticada respondeu `forge_mcp_retry_correlation_required` e não produziu efeito; claim/progresso foram registrados pelo conector Forge MCP. O receipt histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` permanece uncertain e não foi repetido. Nenhum arquivo, grant, GPT Run, processo ou dado do produto Achegue-se foi alterado.


## Atualização live — 2026-11-27 09:06 UTC

- Readback de `forge_connection_status` e `forge_catalog_tools` confirmou Forge Achegue-se alpha48 online, 43 ferramentas, digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`.
- O fail-closed foi reproduzido ao focar OrdaX Forge alpha42: Forge MCP retornou `forge_browser_inspection_no_focused_authorized_tab` sem DOM da janela. Ao devolver foco ao Chrome Achegue-se, a inspeção recuperou DOM 929×981, sem truncamento. A captura Computer Use separada mostrou Page rev10, SHA `8e91262d2fa2`.
- `Ctrl+R` recarregou o renderer. A primeira tela mostrou Pages em carregamento; após a recuperação, a apresentação voltou à Page rev11, SHA `fdf4078ec569`. `forge_app_ui_inspect` voltou em DOM revision `ab0e9b6610d0ebd5f3d8454bb6abd338aa68a9ba08ec8aab601581e481793cd5`, 929×981, `truncated=false`. O MCP continuou com `physicalPixelsVerified=false`.
- Page rev12, SHA-256 `ef65182e0de6f1b6c23862aa0e9de1b2bb8d09981d885bf93112279134f5116f`, foi relida com conteúdo exato; o update receipt foi `command_b23ff13a-f88b-4e1f-8e66-dc7d036c6952`. Checkpoint generation 109 receipt `command_cbb0e969-dcd7-4b81-b83a-0796a250e035` e claim renew receipt `command_d75c959f-83bd-41f5-b680-bd4677d8a5b5` tiveram readback. Lease até 09:35 UTC.
- Reload do renderer não reiniciou o processo Node Host e não testou múltiplas sessões foreground no Host real. Contagens permanecem 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA e zero APROVADA; nenhum arquivo, grant, Run, processo ou dado de produto foi alterado.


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


## Recovery após reload do renderer — 2026-11-27 12:14 UTC

- Ctrl+R na janela existente mostrou carregamento transitório; após estabilização, a captura Computer Use viu Pages e matriz rev32 em 931×1013. Forge MCP recuperou `forge_app_ui_inspect` (renderer `ab0e9b6610d0ebd5f3d8454bb6abd338aa68a9ba08ec8aab601581e481793cd5`, 929×981, `truncated=false`).
- Após CAS, a UI física mostrou Page rev33, prefixo SHA `bf40951eb6b5`; `forge_project_page_read` e `forge_project_pages_list` confirmaram o hash completo e a Page de integração rev62. O receipt CAS é `command_c3b1bf67-57ae-4dcc-b986-1ef15116f092`.
- O reload reiniciou o renderer, não o Node Host. Flags de attestation MCP permanecem false; a ferramenta continua PARCIAL, sem mudança nas contagens live. Memória/progresso e liberação da claim geração 124 foram lidos de volta. Nenhum conteúdo funcional do Achegue-se foi alterado.


## Gate Owner e receipt histórico — 2026-11-27 12:43 UTC

- O catálogo Forge Achegue-se continua alpha48, 43 ferramentas, digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`. `forge_work_repositories` mostra `washingtonmsdj/acheguese`, mas somente como associação de Task; não concede filesystem nem execução.
- `forge_project_repositories` permanece BLOQUEADA porque falta raiz local selecionada pelo Owner. Não houve alteração de grant. O código local e as fixtures indicam que apenas o seletor nativo do Owner pode criar/revogar essa raiz; Read, Write e Process são permissões distintas.
- `forge_command_get` consultou `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` sem replay. Resultado: `repository_process_start`, `uncertain`, `forge_repository_process_outcome_uncertain`, `externalEffectsVerified=false`; Forge status ainda mostra um comando incerto e zero Runs ativos.
- Testes locais no checkout Forge: `forge-local-repository-owner-bindings` 12/12, `forge-local-repository-owner-restart` 1/1, `forge-local-repository-owner-ui-contract` 2/2, `forge-repository-owner-read-port` 24/24; `host-browser-server` 13/13, `forge-live-workbench` 6/6 e `npm run check` OK. Todos são resultados locais/fixtures; não aprovam chamada live nem autorizam o projeto Achegue-se.
- Page `page_1973db4b-1dfd-4e29-b761-d178e8dc4af3` matriz atualizada via Forge MCP para rev35, SHA-256 `475a5c5eb0e0520b853505f6deb19d2e81a1224768972e5358421ca980ddae7c`; memória estável e checkpoint Task relidos. Nenhuma ferramenta foi promovida: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.
- O checkout local permaneceu dirty no branch `codex/forge-live-inspection-20261127`, HEAD `9e2222b860716a78f56f6d45db6da3a1cf64d245`; suas nove alterações preexistentes foram preservadas. GitHub MCP confirmou `main` no commit `681ef18655b60d47228a601fc9b887fba9f54224`. Esta publicação altera apenas estes documentos.

## Diagnóstico seguro de rejeições da listagem Pages — 2026-11-27 13:35 UTC

- No Node Host relançado pelo launcher oficial, a listagem com cursor inválido e a consulta `*` foram rejeitadas sem efeito. A resposta inicial do wrapper permaneceu genérica; `forge_action_status` leu os receipts sem reenvio e expôs `forge_page_cursor_invalid` e `forge_page_query_invalid`, com `requiresReconciliation=false`.
- O contrato MCP foi ajustado em `orchestrator-mcp.mjs` para retornar recuperação segura sem ecoar argumentos; cobertura local: teste novo 1/1, busca/paginação 3/3, `orchestrator-service` 52/52, sintaxe e diff limpo. Branch baseada na main `269c609ee51381299a66ad68f84f76532ad58e20`; commit de teste/código `71867548030bd12202fba02437192d63ce16c4cf`.
- Host PID 15644, listener `127.0.0.1:60821`; Forge MCP voltou à mesma instância alpha48/43 e digest `b22875c2d9031481c4e1f2f8f488bd92b97f4fd236820cdcc0cce1e2073abf2d`. Computer Use capturou fisicamente Pages e matriz rev36; integração permanece rev62. Nenhuma alteração de Page, arquivo, grant ou dado funcional do Achegue-se ocorreu.
- Classificação mantida: `forge_project_pages_list` PARCIAL; totais 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA. A rejeição com detalhe em `forge_action_status` fecha apenas esse cenário de entrada inválida; não conclui os demais gates.


## Diagnóstico seguro de argumentos e CAS Pages — 2026-11-27 14:13 UTC

- Fixture local cobriu rejeições de schema, título com controle, Markdown UTF-8 acima de 64 KiB, conflito de revisão, atualização sem mudança e vínculo sem confirmação. `orchestrator-service` 53/53, busca/paginação Pages 3/3 e `npm run check` OK.
- O adaptador expõe códigos fixos e próximos passos; não devolve argumentos ou conteúdo privado. Escritas com resultado incerto mantêm `requiresReconciliation=true`. Nenhuma escrita foi enviada ao Achegue-se.
- PR #55 integrada na main em `d9e90ef232d992c8bc1586e90cd326d48f623aaa`; CI final #192 (`46013480399`) passou nos três jobs.
- Host em `127.0.0.1:60821` mostrou Pages e a matriz rev36. Forge MCP: alpha48, 43 ferramentas, digest `b22875c2…`; contador de recibos incertos continuou em 1 sem replay.
- `forge_project_pages_list` continua PARCIAL; totais da matriz: 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.


## Limite UTF-8 das Pages e publicação do contrato MCP — 2026-11-27 18:16 UTC

- A implementação canônica limita Markdown a 65.536 bytes UTF-8 (`Buffer.byteLength`); o schema MCP também permite `maxLength=65.536` caracteres, então texto multibyte pode cumprir o schema e exceder a validação do App. Create e update agora explicam o limite em bytes no tool e no campo `content`; o comportamento de escrita e as autorizações não mudaram.
- A tentativa de anexar este registro à matriz Achegue-se rev42 não alterou a Page. Cálculo do payload: 65.363 caracteres/66.709 bytes, 1.173 bytes acima do limite. A evidência foi preservada em Page de apoio Forge MCP `page_efd66495-14c6-4018-a01c-382287226771`, rev4, SHA-256 `592d5656ee15f6b97bbcabe65dbab7e908f4162d907884e01c236c19bb0445da`, ligada à Task da missão.
- Cobertura local: Pages + compatibilidade Runtime 7/7; diagnóstico MCP oversized 1/1; `npm run check` e `git diff --check` passaram. Host Achegue-se reiniciado da revisão local, mesma instância alpha48; catálogo 43, digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`. `forge_project_page_update` live CAS rev1→rev2 succeeded e readback confirmado; captura física da UI e relatório DOM MCP foram mantidos como evidências separadas.
- PR #60, criada sobre main `71d08d4e9e022448a396427d8d80c0d55c52733f`, teve o commit de código/teste `4142829c4baa2bcbf161a5f28be4eda23b3ca021` validado pelo workflow `Forge validation` run 202: `forge-app`, `edition-contract` e `forge-git` passaram. Esta anotação entra no mesmo PR; seus checks serão executados novamente. A PR permanece aberta, sem merge.
- O estado da matriz live continua 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA e zero APROVADA. Nenhum grant, Run, processo ou dado funcional do Achegue-se foi alterado.


## Reconciliação precisa para rejeições de Page — 2026-11-27 14:21 UTC

- Fixture: `orchestrator_invalid_input`, título/conteúdo inválido, CAS obsoleta e no-op são rejeições sem execução e retornam `requiresReconciliation=false`; UPDATE sem confirmação e vínculo não confirmado preservam `true`.
- Regressão MCP 1/1, busca/paginação Pages 3/3, `npm run check` e `git diff --check` passaram. O teste força SQLite a ignorar UPDATE e confirma que a revisão persistida não mudou. A suíte completa 53/53 é evidência do checkpoint anterior; esta extensão recebeu regressão direcionada.
- Sem mutação no Achegue-se; ferramenta permanece PARCIAL, 32 PARCIAL, 10 NÃO TESTADA, 1 BLOQUEADA, zero APROVADA.


## Publicação da orientação UTF-8 na main — 2026-11-27 18:38 UTC

- PR [#60](https://github.com/ordaxsystems/forge/pull/60) foi squash-merged em `5aaf8c14c0e5e9c92f22e8866a2c33cb7df76efc` após o head final `2b66e5154eef86dff6c163a48adc06730ca61804` passar o workflow `Forge validation` run 203 (`46048768918`): `forge-app`, `edition-contract` e `forge-git` passaram.
- O checkout limpo local de `main` foi atualizado por fast-forward e conferido com `origin/main` em `5aaf8c1`; a árvore validada da revisão é `406f6d34ad15ecd99142d43182d38f14afc23ccc`. O branch de validação e `main` têm a mesma árvore.
- Pós-merge, `forge_catalog_tools` confirmou 43 ferramentas e digest `13cd2ea49a3779a2976ea2da1cdca938a3b75e9d4d912aa4d8baf609d052f36b`; create/update seguem expondo o limite de 64 KiB UTF-8. `forge_app_ui_inspect` reportou DOM em 1920×1017, seis headings, 14 controles e sem truncamento; `physicalPixelsVerified=false` permanece, então esta leitura é evidência DOM, não atestado de pixels.
- Registro Forge MCP: Page de evidência `page_efd66495-14c6-4018-a01c-382287226771`, rev8, SHA-256 `07544cfbebc1978e640a79ca889aca6efbc3b2fdfdbefd83f40179db9bd9d592`. O recibo histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` continua `uncertain`, exige reconciliação Owner e não foi repetido; faltam sandbox isolado e portas Owner de processo/repositório para os gates correspondentes.
- O merge atualiza contrato/documentação do Forge. Nenhum arquivo, grant, processo, Run ou dado funcional do Achegue-se foi alterado.

## Navegação acessível do workbench — 2026-11-27 18:58 UTC

- PR [#62](https://github.com/ordaxsystems/forge/pull/62) acrescentou navegação por setas, Home e End nas abas Editor, Canvas e Evidências, com roving tabindex e foco por painel. O patch também tornou os painéis de tabulador acessíveis via teclado.
- Cobertura local direcionada: `forge-workbench-narration.test.mjs` e `forge-live-workbench.test.mjs`, 10/10; `npm run check` e `git diff --check` passaram. No Forge Achegue-se aberto, setas percorreram Editor → Canvas → Evidências → Editor (wrap); End e Home focaram a última e a primeira aba. O Canvas continuou informando que o preview está indisponível neste escopo.
- O workflow `Forge validation` run 207 (`46052960987`) passou nos três jobs: `forge-app`, `edition-contract` e `forge-git`. PR #62 foi squash-merged em `97fc0e261ea6820cda52654671220e8a1c774402`; o checkout local `main` foi fast-forwarded ao mesmo commit.
- Nenhum arquivo, grant, Run, processo ou dado funcional do Achegue-se foi alterado. Permanecem o comando histórico `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` incerto (sem replay), ausência das portas Owner de repositório/processo e os 11 cenários que exigem projeto/Task sandbox isolado.

## Editor do workbench em janela estreita — 2026-11-27 19:13 UTC

- No breakpoint de 1100 px, o limite da lista de relatos foi reduzido para 34vh (mínimo 180 px) e continua com rolagem interna. Isso aproxima as abas e o Editor sem remover o histórico.
- Teste Computer Use em janela de 931×1013 após recarga: abas e título do Editor ficaram visíveis no primeiro viewport; ArrowRight moveu o foco/seleção do Editor para Canvas. O Canvas continuou indicando preview indisponível neste escopo.
- Regressões forge-live-workbench.test.mjs + forge-workbench-narration.test.mjs: 10/10; npm run check e git diff --check passaram. Nenhum dado funcional do Achegue-se foi alterado.

## Verificação local complementar — 2026-11-30

- Fonte local: main em 4b1a290875e7e1c12b00c1be56cd4b6e14aacb3c, igual a origin/main no início da checagem; um único worktree. Esta nota não altera retroativamente o snapshot live de 28/11/2026 04:11 UTC acima.
- Host da edição Achegue-se iniciado pelo launcher canônico: http://127.0.0.1:51793/, HTTP 200, título Forge Achegue-se; processo Node supervisionado permaneceu ativo durante a checagem.
- Testes locais na mesma revisão: Host 17/17, Gateway Node 5/5, npm run check OK. Nenhuma validação de CI remoto foi executada nesta rodada.
- Readback do catálogo Forge MCP: zero Runs ativos; um receipt histórico uncertain; execução autônoma desativada. repository_file_write ausente do catálogo; repository_document_open/apply/save presentes. Não inferir grant, autorização funcional ou escrita física a partir da presença das ferramentas.
- Nenhuma mutação funcional no Achegue-se foi feita; o receipt incerto não foi repetido. Sem inspeção visual autorizada nesta sessão, a evidência de UI permanece pendente.