> **Snapshot historico de 23/11/2026.** Estado atual: [arquitetura](ARCHITECTURE.md), [Canvas](FORGE-CANVAS.md) e handoff vivo do MCP.

# Forge Achegue-se — checkpoint de implementação 2026-11-23

Autoridade: [Forge-Achegue-se-Arquitetura.md](https://chatgpt.com/library?file_id=libfile_f2956a15ea288191b7fc9def11dd0a36&account_id=personal), subordinado aos contratos de Owner, Tasks e Forge MCP existentes.

## Instância, preservação e handoff

- Instância verificada: `5441123d-00f8-4707-b67d-6720f0e2ebf7`, versão **0.2.0-alpha.42** (ainda instalada).
- Projeto `project_f8aabdcf-fe1c-40b6-8a67-a452ce01ff8e`, Task **já existente** `task_03d8978f-848d-4b70-8f37-c02b2a4c205d`.
- Repository do produto: `washingtonmsdj/acheguese`. Não assumir que o checkout local esteja limpo/autorizado sem `repository_inspect` + `repository_git_status` com claim e Owner grant atuais.
- Última tentativa de claim: `blocked_unreconciled_effects` por `repository_process_start` incerto, `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e`. **Nunca reexecutar o comando** por conveniência.
- Correção de conciliação de no-spawn validada e integrada à Forge `main` pela PR #3, commit `7bfdebdd48a588cc61ac78c98c7eae6943501ead`. Não instalada no desktop até nova evidência.
- Nunca sobrescrever arquivos locais não commitados, trabalhos de outros chats ou alterar o produto Achegue-se diretamente via GitHub, OrdaX MCP ou disco: alterações do **produto** exclusivamente pelo Forge MCP / Owner.

## Entrega desta PR

- `ForgeSharedDocuments`: documentos no SQLite canônico, `(projectId,taskId,repository,path)` como identidade, conteúdo UTF-8, base SHA256, git HEAD, `revision`, `savedRevision`, eventos ordenados.
- Operações MCP: `repository_document_open`, `repository_document_apply`, `repository_document_list`, `repository_document_snapshot`, `repository_document_events`, `repository_document_save`.
- Abertura via Owner READ, mutações somente com Task claim e CAS de revisão, detecção de drift, idempotência do command receipt; visualização no painel Forge dedicado via a mesma projeção SQLite.
- Salvamento **somente** pelo `repository_file_write` canônico, com CAS de hash e HEAD. O rascunho é preservado em erro, sem reenvio automático de efeito incerto.
- Interface usa notificação `ordax:orchestrator:changed`; fallback de leitura enquanto painel está visível. Ela não fabrica streaming de digitação; mostra texto persistido por cada operação real.
- Testes automatizados de duas alterações pré-save, conflict CAS, requestId repetido, drift físico e segunda conexão SQLite. Testes são sintéticos: **não são prova física no desktop**.

## Gates antes de chamar a entrega de concluída

1. Após CI final verde e merge, publicar uma build Forge nova pelo pipeline canônico, atualizar a **instância real** e verificar `forge_connection_status.app_version`/catálogo com as novas operações. Nunca afirmar atualização pela existência do commit.
2. Reconciliar o recibo histórico sem apagar evidências. Tentar adquirir a Task anterior. Sem claim/Owner READ+WRITE, não editar o produto.
3. Inspecionar checkout do `washingtonmsdj/acheguese`, alterações locais, branch/HEAD e dependências. Respeitar outras Tasks e não misturar worktrees.
4. Abrir o componente real da galeria pelo Forge MCP (`repository_document_open`). Aplicar **dois lotes** pela `repository_document_apply` sem salvar, verificar cada revisão no editor do app e registrar evidências datadas.
5. Salvar pela `repository_document_save`, confirmar SHA físico/HEAD, abrir preview na mesma instância, navegar fotos em mobile/desktop e testar pela operação de processo supervisionado do Forge.
6. Fazer Git/PR/merge somente no fluxo autorizado do projeto; verificar HEAD realmente servido no deploy. Registar recibos de testes, imagens e `work_progress` para handoff.
7. Curadoria: agrupar imagens do mesmo modelo/estatueta, independentemente da certeza do nome de personagem; separar `model_group_id`, proposta de personagem e confirmação humana. Testar agrupamento, metadados e UI sem tocar outras tarefas.
8. Ampliar editor para edição humana concorrente se requerida pelo produto: hoje o painel é leitura de rascunho que o GPT/MCP modifica. Não apresentar como edição bidirecional concluída.

## Não comprovado até este checkpoint

- Instalação da nova build na máquina, grant Owner vigente, claim retomada, UI física funcionando, galeria editada/testada, integração Git do produto, curadoria concluída, publicação ou revisão servida.
- A `main` da Forge é separada da `main` do Achegue-se.


---

## Checkpoint de execução real — 2026-11-23 10:30 UTC (prevalece sobre status anteriores)

- **Instância REAL** `5441123d-00f8-4707-b67d-6720f0e2ebf7`, online, Node Host `0.2.0-alpha.43`. Build fonte atual antes desta PR: `669b1ef54877a4cf4ba28b1677bc4351984fba1b`. **A instalação da PR #7 só poderá ser afirmada após o fast-forward e a reabertura física.**
- Corrigido catálogo remoto na PR #5 (`c8640891`): seis ferramentas `forge_repository_document_*` presentes no catálogo da própria instância.
- Corrigida tela inicial vazia do Node Host na PR #6 (`669b1ef5`): o módulo `/forge-shared-document-ui.mjs` faltava no STATIC_FILES, retornava HTTP 401 e impedia carregar o `ui.js`. Após instalação, a rota passou a HTTP 200 e PrintWindow da janela Chrome confirmou o **Painel do projeto — Achegue-se**.
- PR #7 posiciona o **mesmo** editor compartilhado acima do resumo do dashboard para observação direta do texto, mantendo o leitor SQLite existente. Sem second store e sem edição fictícia.
- Task **existente** `task_03d8978f-848d-4b70-8f37-c02b2a4c205d`, claim exclusivamente mantido na geração **5** (renovado; token é secreto e NÃO deve constar nos documentos). Produto local `washingtonmsdj/acheguese` @ `0725851470cc28c65024456227ea12e02ff33765`, `main` limpa no preflight; conferir novamente se outros chats alterarem.
- Rascunho REAL `src/modules/classifieds/pages/ClassificadoDetailPage.tsx` aberto pelo Forge MCP. **Antes de salvar:** revisão 1, `savedRevision=0`, recibo `command_ea63327c-7075-4982-a489-077186a280fc`: navegação teclado ←/→/Esc, diálogo acessível, foco e botão fechar; revisão 2, `savedRevision=0`, recibo `command_af55480d-086d-440b-8b1a-e77df0e7206b`: swipe horizontal, área de imagem responsiva, setas acessíveis. Os dois eventos estão preservados no SQLite, e o arquivo **físico permaneceu com SHA antigo** `e64d459ceda2f161bf1877fac546472601359088cc2b7705db1b70b559c72662` durante essas revisões.
- Só depois de ambos os batches, `repository_document_save` usando writer canônico retornou `externalEffectVerified=true`, `writerCommandId=command_8363a7e9-1f4b-4544-b8ac-8ee6efe46104`. Hash verificado independentemente no disco: `317555026a891bd8e3340498e40c54620e43453ca42a8e6c0b38fa4577b5f629`, `revision=2=savedRevision`, `dirty=false`. **Nenhuma alteração direta do produto via OrdaX MCP, GitHub ou disco.**
- Backups SQLite verificados antes dos cutovers, o último com o documento salvo em `%LOCALAPPDATA%\\OrdaX\\Forge\\editions\\acheguese-forge\\recovery\\before-ui-module-2026-11-23T10-26-34-029Z-be2803\\snapshot.sqlite`, SHA `c9214cbf1379bce615b8bf3c2077271814638500439e8e3226cced453adf7792`.
- Processo de descoberta git grep via Forge concluído `exitCode=0`. Pré-teste `node -e` via Forge concluiu `exitCode=0` e detectou dependências ausentes (`vite,vitest,typescript,playwright`). Instalação `npm ci --prefer-offline` solicitada **uma única vez** via Forge MCP; processo `process_5049a90d-d748-4097-af3a-047d59024558` terminou **stopped/exit1/reason=owner_or_repository_revoked**: **não declarar dependências prontas nem testes aprovados**. Não reenviar operações incertas; verificar grants e se arquivos/diretórios foram parcialmente criados antes de repetir.
- Preview de ficha multi-fotos, navegação real mobile/desktop, testes de produto, git commit/PR do Achegue-se, entrega e revisão servida **AINDA PENDENTES**. Editor SQLite + escrita física são prova parcial, não prova visual final. Após instalar PR #7, capturar janela com editor na primeira dobra e atualizar evidência.
- Curadoria futura: agrupar por estatueta/modelo independentemente de nome de personagem, preservando origem e atribuição incerta, sem reclassificar trabalhos paralelos. Não concluir sem caso real.
- Recibo antigo `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` **continua histórico/incerto e NÃO foi repetido**; a PR #3 permite takeover somente com prova de no-spawn.
