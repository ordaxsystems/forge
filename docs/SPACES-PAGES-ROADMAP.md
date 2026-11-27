# Forge Spaces e Pages — contrato e aceitação

Referência específica de conhecimento e apresentação, subordinada à [arquitetura](ARCHITECTURE.md). Space é Project existente. Page é documento Markdown de conhecimento no SQLite do mesmo projeto, não rascunho de código, memória automática nem prova de execução.

## Modelo e API

Implementação: apps/forge/product/src/forge-project-pages.mjs; schemas em forge-contract.mjs; UI em desktop/forge-pages-ui.mjs. Persistência nas tabelas forge_project_pages, forge_project_page_revisions e vínculos Task existentes. Não criar outro armazenamento.

- project_pages_list: busca indexada, cursor vinculado a projeto/query, limit 1–100.
- project_page_read: corpo, revisão, hash e identidade exatos.
- project_page_revisions: trilha limitada de revisões; não armazena cópias integrais de cada corpo.
- project_page_create / project_page_update: recibo idempotente, update por expectedRevision CAS; título até 180 caracteres, conteúdo até 64 KiB UTF-8.
- project_page_task_links / project_page_task_link_set: relações explícitas Page–Task no mesmo projeto, sem executar tarefa.
- project_handoff: contexto e referências de Pages vinculadas, consultar corpo pela leitura canônica. Não duplicar conteúdo de fonte Git em Page.

## UI e continuidade

Pages na sidebar: pesquisar, listar, abrir, editar e salvar por revisão. No editor, fonte e prévia Markdown ficam lado a lado e a prévia acompanha título e conteúdo enquanto são editados; HTML cru e imagens remotas permanecem inertes. Tabelas mantêm palavras legíveis dentro das células e rolam horizontalmente quando excedem a largura disponível. Conflito preserva rascunho e exige nova leitura; não sobrescrever texto mais recente. project_presentation_set conduz área, Page/Task/arquivo/rota via cursor existente; project_activity fornece projeção e SSE atualiza a UI. Usuário controla Seguir navegação do GPT. Para o Editor/Canvas, consultar [contrato Canvas](FORGE-CANVAS.md).

Conversa de trabalho: forgeUserNoteCreate registra entrada humana no mesmo SQLite, operação exclusiva da sessão local. GPT lê project_activity e responde com work_progress. replyToSeq somente para kind=result e nota da mesma Task, sem duplicar resposta final. Relato não prova execução e não inicia conversa GPT automaticamente.

## Gates e estado

- S0: API, persistência, CAS e busca implementadas.
- S1: UI Pages e leitura/escrita MCP→UI verificadas fisicamente em 24/11/2026 (PRs 24–25, commits 57b202c1 e 4337388e; Page revisão 4, recibo command_e951cd25-b483-4aa3-a724-da644a1abad0).
- S2: vínculos explícitos e busca/cursor implementados; retomada completa por segunda conversa e referências externas ainda exigem homologação.
- S3: navegação MCP e três colunas comprovadas (PRs 24–28); entrada/resposta vinculada comprovada (PRs 29–30, commits 084f1c8d e 10d059a5, eventos 124/133). Preview vivo agora tratado pelo Canvas, não pelo antigo plano estático.
- S4: colaboração ampliada, sincronização entre dispositivos, distribuição e estabilidade de longa duração não homologadas. Não presumir autoenvio GPT.

Revisões históricas e evidências anteriores disponíveis no Git. Atualizar estado com testes/recibos reais, não duplicar arquitetura ou criar outro roadmap.
