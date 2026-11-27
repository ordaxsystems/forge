Warning: truncated output (original token count: 23555)
Total output lines: 480

# Forge MCP — matriz de homologação

Revisão: 27/11/2026. Snapshot validado a partir da `main` remota; o renderer Markdown compartilhado está no commit `8e1a7b81a03ce9d21f245d25bda88540b6437d60`. A matriz acompanha evidências; os contratos executáveis continuam em `forge-contract.mjs`, nas projeções e nos testes.

## Estado do ciclo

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
- Isto valida reload do cliente/renderer, não reinício do Host, acesso ao repositório nem efeito físico no Achegue-se. Nenhum arquivo do produto foi alterado; não houve execução nem aceitação da Task. Captura analisada na sessão…5555 tokens truncated…síveis. Captura analisada na sessão, sem imagem durável.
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

