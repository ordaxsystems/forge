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
