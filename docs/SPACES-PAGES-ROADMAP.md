# Forge Spaces + Pages — produto, arquitetura e execução

**Decisão do proprietário: 23/11/2026.** O Forge será a implementação própria de um ambiente de trabalho persistente comparável ao ChatGPT Spaces, mas com execução real pelo GPT usando Forge MCP. Assim como OrdaX MCP é a alternativa própria ao Remote Desktop Commander, Forge terá conhecimento, organização, continuidade, interface e efeitos verificáveis integrados. **Não depende do ChatGPT Space para funcionar.**

**Owner de código:** `ordaxsystems/forge` — `apps/forge/product`. Este documento define os requisitos específicos de Spaces/Pages do Forge. `docs/ARCHITECTURE.md`, `AGENTS.md` e `docs/CUTOVER.md` continuam governando os limites entre edições, grants, Git, MCP, app e instalação. O arquivo `Forge-Achegue-se-Arquitetura.md` e as conversas “Implementar reformulação do Forge” / “MCP usando o Forge” orientam a primeira aplicação; não são prova de E2E nem concedem acesso a arquivos.

## 1. Produto e SSOT

```text
Usuário + GPT (outra conversa pode retomar)
             |
    Forge MCP genérico autenticado
             |
  Core/SQLite existente (Projects, Pages,
  Tasks, claims, eventos e command receipts)
             |
        Forge Desktop / UI
             |
  adaptador da edição Achegue-se, OrdaX...
             |
   Owner-granted arquivos/Git/processos
```

- **Space lógico = Project existente do Forge**, com identidade e escopo de autorização persistentes. Não criar tabela `spaces`, outro gerenciador de projetos, outro SQLite, novo scheduler, novo login ou daemon. O nome “Space” é conceito de experiência/organização. A edição dedicada Achegue-se tem **um único projeto autorizado**, não poderá criar projetos extras apenas pela nova apresentação. Multi-Space interprojetos exige decisão específica sobre isolamento/edições e gates do cutover.
- **Page:** documento Markdown do projeto, com Page ID estável, título, conteúdo, revisão, hash e histórico imutável de revisões. Não é arquivo de checkout, rascunho de código, memória de modelo nem Task. O conteúdo de Page não é prova de efeito externo.
- **Task:** unidade de execução, claim, persistência operacional, histórico de comandos e evidências. Uma Page pode acompanhar uma Task, mas não pode emitir novos grants ou reexecutar um receipt incerto.
- **Forge Shared Document:** rascunho de arquivo real do repositório, associado a Task, versão de disco e Git HEAD. `repository_document_*` continua sendo o caminho exclusivo para mudanças de código e salvamento do produto.
- **MCP:** mesmo catálogo, serviço e ledger para MCP e interface, com controles de permissão pelo projeto real. O GPT executa; o Forge App apresenta e armazena.
- **OrdaX MCP:** exclusivamente evolução, testes e recuperação do próprio Forge/Host/MCP; jamais writer alternativo do produto Achegue-se.

## 2. Contrato inicial — incremento implementado no Core (candidato local)

| Operação Forge MCP | Semântica | Evidência |
| --- | --- | --- |
| `project_pages_list(projectId)` | Lista limitada de Pages no Space/projeto; não retorna corpo de documentos | Identidade e revisão por Page |
| `project_page_read(projectId,pageId)` | Lê exatamente uma Page dentro do mesmo projeto | Conteúdo, SHA-256 e revisão |
| `project_page_revisions(projectId,pageId)` | Histórico limitado de títulos, SHA-256 e revisão; sem conteúdo duplicado por versão | Trilhas de revisão |
| `project_page_create(projectId,title,content?,requestId)` | Cria Page com recibo transacional idempotente | Page ID, revisão 1 e hash |
| `project_page_update(projectId,pageId,expectedRevision,title?,content?,requestId)` | CAS exato; rejeita conflito e operação sem mudança | Revisão N+1 e hash |

As operações usam `forge_project_pages` e `forge_project_page_revisions` **dentro do SQLite existente** `Store`, com FK para `lab_projects`; o registro de comandos usa `lab_command_receipts` existente. A tabela de revisão é apenas **trilha/hash**, não cópia de todas as versões; versão atual está na Page. Revisions e corpo são dados locais, não mudanças no Git. Todas as ferramentas respeitam o mesmo `requireAccess` e escopo de projeto já aplicados pelo Service.

**Limites do incremento:** 64 KiB UTF-8 por Page, título máximo de 180 caracteres Unicode, 100 Pages/revisões por leitura com `hasMore`. Sem busca, anexos, exclusão, associações explícitas Task↔Page, navegação visual, sync entre dispositivos, exportação ou Pages colaborativas nesta etapa. A listagem limitada não é paginação concluída; adicionar cursor antes de prometer espaços grandes.

## 3. Inventário: o que existe e o que não existe

| Capacidade | Estado em 23/11/2026 |
| --- | --- |
| Projeto dedicado Achegue-se, Tasks/claims/memória | **Confirmado no Host Forge alpha.48** como ferramenta/estado da instância online; E2E cross-chat ainda pendente |
| Forge shared documents/editor em lotes | **Disponível no catálogo**, com relatos físicos de edição/salvamento; reexecutar Gate 1 para confirmação independente |
| API de Pages em Core/MCP | **Implementação local candidata**; só marcar verde após testes, commit, CI e catálogo da versão instalada |
| UI de Spaces/Pages no Forge | **Não implementada** nesta primeira entrega |
| Vários Spaces/projetos numa única edição dedicada | **Não habilitado**; isolamento e modelo de instâncias ainda precisam ser definidos |
| Compartilhamento automático com outra conversa GPT | **Não automático**; outra conversa pode consultar Page pelo Forge MCP com autenticação e acesso à mesma instância |
| Persistência/revisões das Pages após restart | **Exige teste local** do mesmo SQLite, seguido por teste físico da edição instalada |
| Instância única do Forge no desktop | **Reportada**; não homologada após ciclo de reboot/segunda abertura |
| Entrega pública do Achegue-se | **Não executada nem certificada** por este incremento |

## 4. Roadmap, priorizado por valor e gates

### S0 — Base de Pages e integração canônica (primeiro incremento)
- Implementar Page no mesmo SQLite e Ledger com CAS, SHA-256, revisões limitadas e escopo de projeto.
- Expor contratos MCP de list/read/create/update/revisions pelo Owner Core atual, sem novo endpoint ou transporte.
- Cobrir criação, update concorrente, idempotência, reinício, isolamento entre projetos, limite de tamanho, integridade SQLite e negativa de grant.
- **Gate S0:** testes locais e CI oficiais aprovados; versão instalada expõe as ferramentas. Até então, registrar **código candidato**, não capacidade de produção.

### S1 — Interface visual do Forge para Pages
- Barra lateral de Spaces/Projects e Pages; em edição dedicada, mostrar o único Space real e bloquear criação de outros.
- Abrir/editar Page com estado de revisão, rascunho local, Salvar real via CAS; erro de conflito/ausência de permissão aparece na UI.
- Reusar Host e renderer; nenhuma segunda instância, SQLite ou modo simulador.
- **Gate S1:** criar Page pelo GPT, observar no mesmo app; editar pelo app e reler pelo MCP; reabrir após restart.

### S2 — Referências e continuação por Tasks
- Vínculos explícitos `Page↔Task`, evidências verificáveis, referências de documentos sem copiar arquivos.
- Leitura indexada/busca autorizada, paginação real e trilha de origem; jamais transformar texto do GPT em prova de mudança externa.
- **Gate S2:** duas conversas consultam a mesma Page, uma Task é retomada sem claim simultâneo nem replay de comando incerto.

### S3 — Execução integrada
- Editor ao vivo de arquivos do checkout, processos/testes, prévias reais, inspeção visual/DOM e curadoria Achegue-se reunidos na mesma Task, com Pages de acompanhamento.
- O trabalho sobre Achegue-se continua 100% pelo Forge MCP, via Owner verificado e grants separados.
- **Gate S3:** abrir galeria real → dois lotes visíveis antes do save → salvar com readback → preview celular/desktop → testes → capturas e recibos correlacionados.

### S4 — Produto Forge multi-Space e entrega
- Revisar se múltiplos Spaces são projetos independentes, filhos ou apenas vistas em uma instalação única. Manter isolamento entre edições e não transformar edição dedicada em multiplexador cross-project.
- Busca, templates, arquivamento, sharing, exportação, abertura por links e UI acessível após consolidar os contratos.
- **Gate S4:** testes E2E duas edições com isolamento total, reinstalação/rollback e publicação canônica, sem serviço paralelo e sem perda de Tasks.

## 5. Checklist de aceitação — sem falsos positivos

- [ ] Execução de `node --test test/forge-project-pages.test.mjs` sem falhas.
- [ ] Testes Forge existentes e CI oficiais do HEAD final.
- [ ] Reconciliação de efeitos incertos antes de qualquer replay, inclusive históricos.
- [ ] Ferramentas novas anunciadas pelo MCP da **versão física instalada**, com grants corretos.
- [ ] UI Forge mostra Pages/Task/revisão e reconcilia estado com o mesmo Host após reboot.
- [ ] Uma janela/Host verificados e resultado persistido com hash.
- [ ] Trabalho real no Achegue-se visível no Forge, sem escrita paralela por OrdaX MCP.

**Importante:** incluir a classe `ForgeProjectPages` e os contratos MCP em código não significa que a versão alpha.48 instalada já os oferece. Atualizações físicas, cutover, testes de interface, publicação e aceitação têm gates próprios.

## Checkpoint da implementação candidata — 23/11/2026

- **Código:** novo serviço Pages no SQLite do Forge; operações MCP e Owner ingress adicionados; teste de revisão, CAS, reinício e isolamento entre projetos. Conteúdo Markdown é preservado sem a normalização genérica de espaços; nomes de Pages usam normalização do contrato já existente.
- **Prova positiva:** `node --test test/forge-project-pages.test.mjs` — **3/3 PASS**, saída exit 0 no Windows autorizado. O teste específico `Draft and event history survive Forge restart with one SQLite SSOT` também deu **1/1 PASS** depois de fechar o segundo handle SQLite antes de remover a fixture. `git diff --check` — exit 0.
- **Correções de testes existentes:** operações read-only de documento recebiam indevidamente campos `claimToken/claimGeneration`, rejeitados pelo contrato; a fixture foi ajustada para emitir exatamente o schema anunciado. Limpeza de SQLite Windows era feita antes de fechar o segundo handle; ordem corrigida sem relaxar integridade.
- **Catálogo reconcilidado na candidata:** o teste antigo comparava equivocadamente o conjunto global de capacidades do App (83 antes das Pages; 88 após) com o orçamento de 64 ferramentas efetivamente anunciado por um Owner dedicado. A projeção real `FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS` contém **61 operações**. O contrato de testes agora exige **≤64 nesta projeção autorizada**, unicidade e presença de todo o subconjunto SQLite, além de validar ferramentas retornadas pelo cliente de testes. **Não foi elevado o orçamento, ocultado teste nem retirado grant real.**
- **Integração direcionada:** Pages, rascunhos compartilhados, MCP multi-projeto e dashboard: **15/15 PASS, exit 0** no Windows autorizado antes do incremento visual.
- **S1 iniciado (código não instalado):** navegação `Pages` no dashboard dedicado, leitura pelo mesmo `orchestratorInvoke`, resultado restrito ao projeto corrente, prevenção de resposta assíncrona obsoleta, pré-visualização Markdown por `textContent` (sem HTML interpretado) e botão de atualização manual, sem segundo renderer/serviço/Store ou editor de produto alternativo. Ainda faltam E2E físico da UI e integração com a versão publicada.
- **Não aprovado ainda:** suíte integral, CI, merge, instalação, UI visual validada, edição de Pages pelo App, múltiplos Spaces em edição dedicada e E2E GPT→Forge→app. Nenhuma modificação do produto Achegue-se foi realizada por OrdaX MCP.

## Continuação S1 — editor visual e reconciliação com o MCP (23/11/2026)

**Base integrada:** PR #15, commit `9c20597f104fa918e7bce10693eba6efbe356b48` na `main`; três checks oficiais verdes. Uma Page Forge nativa de integração foi criada pelo Forge MCP no projeto Achegue-se com revisão 1 e atualizada via CAS para revisão 2. A releitura do mesmo MCP comprovou o histórico de hashes e revisões. Instância com **um Host e uma janela** após abertura pelo launcher canônico.

**Próximo incremento em branch:** `desktop/forge-pages-ui.mjs` substitui o código local anterior de leitura de Pages e atende ao mesmo `api.orchestratorInvoke`. Suporta listagem, criação, edição de título/Markdown, salvamento por uma única chamada com requestId, revisão CAS, readback de identidade/hash/conteúdo, mensagem de conflito, preservação do texto em resposta incerta e bloqueio de reenvio automático. Markdown é renderizado como texto, nunca HTML executável. A leitura de mudança externa ocorre **somente enquanto a área Pages está aberta** a cada 12 segundos, sem novo daemon/scheduler ou SQL de Hyperdrive.

**Defeito real descoberto em smoke do Chromium:** o Host autorizava apenas um mapa explícito de módulos; a nova importação retornava 401, deixando o dashboard em branco. Acrescentada a única rota `/forge-pages-ui.mjs` à allowlist existente, com teste de 200 no módulo e 401 para caminhos não listados. Não ampliar o acesso genérico ao filesystem.

**Provas da PR #16 (integrada à main):** testes focais **11/11 PASS** e os três checks oficiais aprovados. Commit `6874ee3abfb242a4700e3129ac2fe5e1f8a7cca0`. O Host anterior foi encerrado via `/api/shutdown` e reaberto pelo launcher canônico com **uma janela e um Host**. O smoke Chromium confirmou a Page nativa, a revisão 2 e a navegação visível. A primeira tentativa de salvar pela UI foi corretamente bloqueada, sem alteração de revisão e sem replay.

### Gate de política — autoria humana de Pages, sem executor paralelo

**Causa raiz comprovada:** `assertPassiveUiOperation` bloqueava toda mutação em uma edição dedicada, inclusive `project_page_create` e `project_page_update`. O Host retornava erro ao salvar uma Page; o editor preservou o rascunho sem reexecutar. O Forge MCP continuou apto a atualizar o mesmo documento; nenhuma edição do checkout Achegue-se ocorreu.

**Correção estritamente escopada em revisão:** permitir **somente** essas duas operações de conhecimento Forge na interface humana dedicada. Usar o **mesmo** `OrchestratorService`, a mesma autorização de projeto, receipts idempotentes, CAS e leitura SHA-256 da entidade Page. Manter `repository_document_apply/save`, Git, processos, tarefas, claims, permissões e efeitos externos *exclusivos do Forge MCP*. A ponte `tools/call` do renderer permanece incapaz de executar uma mutação MCP, inclusive as duas operações de Pages; isso não é um túnel para efeitos externos.

**Gate S1 verificado após PR #17:** correção de política integrada à `main` em `069b39a296e9d0ef071c61b37426acb4a1d2dd6e`; `edition-contract`, `forge-app` e `forge-git` aprovados. A edição dedicada foi reiniciada graciosamente e a contagem física confirmou **um Host e uma janela Achegue-se**. No Chromium, a Page existente foi aberta e alterada pelo editor visual; a escrita passou pelo mesmo Host/SQLite e foi relida pelo **Forge MCP** como revisão **3**, SHA-256 `8c9f28e2d14fe1d3865c85eed4081eb0be787dbf5a3612aff908125c40bd53e8`, com as revisões 1, 2 e 3 preservadas. Nenhum arquivo do checkout do produto Achegue-se foi alterado. Este E2E confirma edição visual de Pages; não comprova entrega Electron versionada.

**Ajuste UX após o E2E:** o teste de apresentação inicialmente procurou a mensagem `Page salva e relida` em texto truncado a 500 caracteres; a gravação havia funcionado e o Forge MCP confirmou o hash. O aviso estava renderizado **depois** do Markdown longo e podia ficar fora da primeira dobra. A correção coloca avisos de sucesso/conflito **antes** do corpo da Page e antes dos campos do editor, com teste de regressão específico. Este ajuste é visual, não cria segundo caminho de escrita nem altera o contrato MCP.

**Não afirmar:** editor Electron instalado, Pages em múltiplas instâncias, rastreabilidade Page↔Task, busca/paginação ou produto Achegue-se publicado, até passar os gates próprios.

## S2 — incremento 1: vínculos canônicos Page↔Task (23/11/2026)

**Objetivo:** permitir que uma Page de conhecimento do Forge aponte para uma Task real e que outra conversa possa consultar o vínculo pelo mesmo MCP, sem copiar o texto da Task, sem criar claim, sem inferir execução ou acesso ao checkout.

**Implementação integrada à main em PR #19 (commit `2de74b4f156ae47c71e2e54ef6eeccd893170b55`):**
- Tabela forge_project_page_task_links no **SQLite canônico existente**, com project_id, FK para Page/Task e índice por Task. Sem serviço, processo, Worker, banco ou armazenamento externo adicional.
- Duas operações: forge_project_page_task_links (leitura por **Page ou Task**, com escopo obrigatório de projeto) e forge_project_page_task_link_set (ligar/desligar, recibo idempotente), reusando OrchestratorService, acesso do contexto e lab_command_receipts. Só aceita Tasks de trabalho; o chat do coordenador e Tasks de outros projetos são rejeitados.
- O catálogo Node Owner dedicado passa de **61 para 63 ferramentas**, abaixo do teto 64. Não elevar o limite nem publicar mutações de Git ou processos através da UI.
- A área Pages exibe **Tasks relacionadas** com título e ID retornados pelo contrato autenticado; o renderer não possui botão nem permissão de adicionar/remover vínculo. Edição das relações é feita pelo Forge MCP. O conteúdo não é executado nem tratado como HTML.
- Consulta limitada às primeiras 100 relações com hasMore explícito. **Paginação real, busca, indexação, referência documental e retomada cross-chat ainda pendentes**; a relação não aprova automaticamente uma Task ou recupera um Run.

**Provas aprovadas:** 18/18 testes direcionados PASS, incluindo ida/volta Page↔Task, idempotência, persistência depois de fechar/reabrir SQLite, Task do coordenador rejeitada, isolamento entre projetos, limite MCP e integração de UI. Os workflows oficiais `edition-contract`, `forge-app` e `forge-git` passaram. A PR #19 foi integrada à main. E2E físico: o Forge MCP criou **um vínculo persistente** com recibo `command_e719238c-0fb5-4386-9184-55b4eda300ef`, `succeeded`, entre a Page `page_527250ce-b197-4921-8033-c3497523d03e` e a Task `task_03d8978f-848d-4b70-8f37-c02b2a4c205d`; leitura por Page e por Task retornou a mesma relação. O Chromium na porta do Host real exibiu a Task vinculada na área Pages e o aviso `referência, não prova de execução`. A verificação física final mostrou 1 Node Host e 1 janela Forge Achegue-se. Nenhum arquivo do produto Achegue-se foi modificado por essa prova.

**Próximo gate:** S2 permanece **parcial**. Os vínculos Page↔Task já foram homologados no Host. A busca/indexação e paginação cursorizada serão documentadas no incremento 2 abaixo; faltam referências externas verificáveis e E2E de continuação cross-chat com claims/grants reais. Não deduzir sucesso de Task a partir do vínculo, nem repetir recibo histórico incerto. A distribuição Electron continua com etiqueta `0.2.0-alpha.48`; nenhum novo instalador foi publicado nesta entrega.

## S2 — incremento 2: busca FTS5 e paginação por cursor (main + Host verificados)

**Escopo:** evoluir a operação existente project_pages_list com query, limit e cursor, mantendo os mesmos grants do Forge MCP e a mesma tabela canônica de Pages. Não adicionar ferramentas, serviço, Worker, banco ou réplica.

- **Busca:** índice textual FTS5 do SQLite, ligado por gatilhos de INSERT/UPDATE/DELETE às Pages canônicas, com backfill atômico das Pages antigas na primeira inicialização. Conteúdo pesquisável continua na tabela principal; FTS5 é apenas índice derivado.
- **Pesquisa segura:** termos Unicode são normalizados como tokens e passados ao MATCH entre aspas, sem permitir operadores arbitrários enviados pelo usuário. Título e Markdown são pesquisáveis.
- **Paginação:** ordenação estável por updatedAt descendente e pageId ascendente, cursor opaco em base64url vinculado ao projeto e ao hash da pesquisa, lotes de 1 a 100. Um cursor de outro projeto/consulta é rejeitado. Não promete snapshot imutável caso outra conversa altere Pages durante a navegação.
- **Interface:** pesquisa explícita no dashboard Pages, paginação de 25 itens com Carregar mais e deduplicação por Page ID; mantém o índice de busca sob a mesma autoridade do Core. O polling de leitura só ocorre com Pages ativas; pausa enquanto o usuário digita.
- **Não alcançado ainda:** paginação das revisões e dos vínculos Page↔Task, busca entre projetos, provas documentais externas, integração com arquivos de produto e conclusão de Tasks por automação.

**Gates aprovados em 23/11/2026:** PR #21 integrada à main em `bf9646e7029fcf05a8ffdbdb541426b055c23334`; 24/24 testes ampliados PASS, incluindo 137 Pages percorridas por cursor sem repetição, busca em Markdown com acentos, atualização do índice, rejeição de cursor fora do projeto, migração após reinício, 10/10 testes de interface e isolamento multi-MCP. CI oficial `edition-contract`, `forge-app`, `forge-git` PASS. Host Node atualizado e único, Forge MCP online, uma janela Forge Achegue-se. Busca real pelo MCP: `Comprovação` retornou a Page de revisão 3; busca inexistente retornou zero. Chromium conectado ao mesmo Host executou ambas as pesquisas pela interface e preservou a referência Page↔Task. Não houve mudança em arquivo do produto Achegue-se.

**Distinção de aceitação:** a **busca real** está homologada MCP→Host→UI; a **paginação de mais de 100 Pages** foi comprovada em SQLite/teste de integração, não em um acervo real de mais de 100 Pages na janela atual (o projeto possui apenas uma). Não afirmar que o teste físico de lotes múltiplos foi realizado. A distribuição Electron segue identificada como `0.2.0-alpha.48`; novo instalador não foi publicado.

**Próxima frente S2:** referencias documentais verificáveis, paginação de revisões/vínculos e retomada entre conversas de Tasks sob claims/recibos reais. Nenhum vínculo Page↔Task equivale a execução concluída, e nenhum recibo histórico incerto deve ser repetido automaticamente.

## S2 — incremento 3: handoff Page↔Task e fencing de claims (main e Host verificados — 24/11/2026)

**Lacuna encontrada:** o Forge já possuía `project_handoff`, Work claims com token/generation e recibos de comandos incertos, porém o handoff não trazia as Pages vinculadas à Task e a decisão somente de leitura não sinalizava um claim ainda ocupado por outra conversa. Isso poderia sugerir continuação a partir do plano mesmo sem haver lease concedida. **Não criar outro orquestrador nem nova ferramenta MCP**.

- O `project_handoff(projectId,taskId)` inclui `linkedPages` para uma **Task de trabalho** selecionada: IDs, título, revisão e hash das Pages vinculadas, limitados a 24 itens e com `hasMore`. O conteúdo não é duplicado; outra conversa usa `project_page_read` com o mesmo projeto. O handoff sem Task e o chat coordenador não recebem relações executáveis.
- A decisão `forgeContinuationDecision` trata claim `occupied` como **bloqueio**, mesmo quando o work plan sugere Task livre. Chat label não atesta identidade; nenhum handoff carrega token, concede lease, envia GPT ou confirma Git. Estado de claim desconhecido é bloqueado de forma fail-closed.
- Uma conversa substituta só pode avançar depois de reconciliar recibos relevantes e **adquirir claim explicitamente** pela ferramenta canônica `work_claim`; a generation bloqueia mutações do proprietário anterior.
- Teste validado em Store SQLite com duas identidades de cliente: A obtém claim, B consulta Page e handoff mas não toma o lease; após liberação explícita B obtém uma generation maior; escrita de A é recusada; o histórico sobrevive ao restart; recibo externo incerto bloqueia nova aquisição sem replay.
- Sem alteração de arquivos do Achegue-se, grants, transportes, catálogo de ferramentas ou distribuição Electron neste incremento. O Host Node foi atualizado pela mesma main, não por um novo instalador. Não afirmar continuidade automática ou duas conversas GPT humanas reais: os testes de concorrência utilizam dois clientes simulados.

**Gates aprovados:** PR #23 integrada à main no commit `1d38bc99dec5b1c6c5a89be53c5373dac3029246`; `edition-contract`, `forge-app` e `forge-git` PASS. Os testes de handoff/claims/duas identidades no Windows autorizado passaram **16/16**. O checkout local foi sincronizado, após remover um `index.lock` vazio antigo, com verificação de ausência de processos Git e arquivo rastreado limpo. O Host único foi reiniciado graciosamente; a janela Forge Achegue-se foi reaberta com o launcher existente. Contagem final: **um Host, uma janela, uma main limpa**.

**E2E Forge MCP real (somente leitura):** `forge_project_handoff` para a Task existente `task_03d8978f-848d-4b70-8f37-c02b2a4c205d` devolveu a Page nativa `page_527250ce-b197-4921-8033-c3497523d03e` na revisão 3, com hash verificado e orientação de leitura exata. O claim antigo estava expirado, mas um recibo histórico `repository_process_start` permanece **uncertain**; o handoff retornou `unresolved_command_receipts`, `requiresReceiptReconciliation=true`, `taskClaimRequired=true`, `taskLeaseGranted=false` e `automaticDispatchAllowed=false`. Não houve aquisição de claim, replay, envio GPT, alteração de arquivos nem aprovação indevida de execução. O recibo histórico permanece intacto.

**Ainda pendente:** uma segunda conversa GPT humana realizar a retomada completa e aceitar trabalho real após reconciliação autorizada; documentação/referências externas verificáveis; paginação de revisões e vínculos; novo instalador Electron (a etiqueta continua `0.2.0-alpha.48`).

## S3 — Forge MCP conduz a apresentação no aplicativo (navegação e texto verificados — 24/11/2026)

**Regra de produto:** o GPT opera pelas ferramentas do **Forge MCP**. O mesmo Forge App, aberto pelo usuário, é o braço **visual, observável e persistente** das ações reais. Abrir, aplicar lotes de texto, salvar, inspecionar, testar, navegar entre áreas, mostrar Pages e selecionar Task devem refletir na interface enquanto o MCP avança. Não basta uma tela estática de processos antigos. Nunca simular digitação, inventar progresso ou concluir uma Task só porque houve movimento de tela.

**Diagnóstico pela interface real:** a edição Achegue-se mostrava apenas o último documento selecionado e o histórico persistido de processos. O workbench seguia novos rascunhos, mas não existia contrato que permitisse ao GPT solicitar explicitamente uma área do aplicativo, uma Page ou uma Task.

**Mudança de arquitetura (sem serviço novo):**
- Um único contrato MCP novo: `project_presentation_set(projectId,view,pageId?,taskId?,requestId)`. Restringe views autorizadas e valida página e Task **do mesmo projeto**. Registra recibo idempotente no ledger atual e revisão incremental na tabela `forge_project_presentation` do **mesmo SQLite**.
- A leitura reutiliza `project_activity(projectId).presentation`, sem acrescentar ferramenta de consulta. O catálogo dedicado permanece **≤64**; nenhum acesso ao computador, Git, arquivo ou claim decorre da apresentação.
- O Host **já notifica mutações remotas pelo SSE existente**. O dashboard acompanha o cursor, com releitura de recuperação limitada; o usuário pode desativar **Seguir navegação do GPT**. Navegação não chama `window.focus`, não muda o foco do Windows e não envia mensagens ao provedor.
- Uma Page específica é aberta pela leitura canônica do seu ID. Um pedido com Task seleciona exclusivamente o rascunho compartilhado da mesma Task; se ainda não houver documento, o editor não substitui pelo arquivo de outra Task. Edições humanas não salvas têm prioridade.
- O quadro **Atividade verificável** incorpora eventos de claim/checkpoint lidos do SQLite e recibos incertos; relatos do GPT são identificados como declarações, jamais prova de arquivo salvo.
- O layout e a paleta existentes foram preservados. Não há segundo Host, processo, renderer, armazenamento ou escritor do produto Achegue-se.

**Critérios físicos obrigatórios antes de marcar concluído:** CI e testes regressivos verdes; confirmação MCP→Host→janela real mostrando a troca de tela e a Page correta; observação do texto/Task correta sem edição fictícia; manter 1 Host/1 janela; comprovar que a UI não se tornou escritor de arquivos de produto; registrar o recibo e seu resultado. O código candidato e testes unitários **não equivalem** a instalação/aceitação física.

### Aceitação física S3 — Forge Achegue-se (24/11/2026)

**Entrega integrada:** PR [#24](https://github.com/ordaxsystems/forge/pull/24), commit `57b202c15384449402fecf79fa7d8f938e53d96e`; correção de identidade da Task na PR [#25](https://github.com/ordaxsystems/forge/pull/25), commit `4337388ef095acffa7e72599952902656cb3eb01`. Os três gates oficiais (`edition-contract`, `forge-app`, `forge-git`) passaram nas duas PRs. Testes focados para o bug Work.id: 8/8 aprovados no Windows.

**Provas pelo Forge MCP e UI real, preservadas no SQLite:**
- `project_presentation_set` abriu a seção **Pages** e a Page `page_527250ce-b197-4921-8033-c3497523d03e` no painel Forge Achegue-se (revisão de apresentação 1).
- A própria Page foi editada **pelo Forge MCP**, com recibo `command_e951cd25-b483-4aa3-a724-da644a1abad0`, revisão **4** e SHA-256 `c2e1f1100d59ba0bb7fd7b81eade79ce68decdbf66647d016ae6b019b71df8a8`. O navegador verificou a seção nova “Aceitação visual MCP → Forge App”, o título, a revisão e o prefixo do hash no painel.
- O MCP abriu **Trabalho ao vivo** com `task_03d8978f-848d-4b70-8f37-c02b2a4c205d`; o painel mostrou “Task selecionada” e o rascunho real `tests/e2e/business-photo-gallery.spec.ts` na revisão salva 4, pertencente a essa Task no `repository_document_list`.
- A área **Tarefas** mudou de tela, mas inicialmente não destacou o Work porque `work_list` retorna `works[].id`, não `works[].taskId`. A PR #25 corrigiu esse mapeamento, e o navegador confirmou a linha “Evolução contínua do Achegue-se pelo GPT e Forge MCP · Aguardando · selecionada pelo MCP”.
- Após integração à `main` e nova abertura **pelo launcher canônico** (sem processo temporário de diagnóstico), o navegador confirmou **Trabalho ao vivo — Achegue-se**, apresentação revisão **6**, a Task correta e o documento salvo correto. Estado final observado no Windows: **1 Host Node da edição, 1 janela Forge Achegue-se, Forge MCP online, checkout local da main limpo**.

**Cuidados operacionais:** uma chamada repetida do executor remoto devolveu um resultado anterior do launcher com URL/porta já inativa. A recuperação foi obtida por uma nova invocação, validação do processo e da porta real, e uso transitório do processo supervisionado apenas para diagnóstico; **esse processo temporário foi encerrado antes da prova final do launcher normal**. Não confiar apenas na mensagem “UI aberta” sem verificar processo, HTTP e janela.

**Limites sem falsos sucessos:** o recibo histórico `repository_process_start` continua **uncertain** e não foi reconciliado, repetido nem marcado como sucesso; nenhuma Task foi reclamada para executar código do Achegue-se. A suíte local ampla `npm test` não foi aprovada integralmente (registrou falhas de testes antigos e chegou ao timeout); os gates oficiais e os testes direcionados citados passaram. Não houve novo instalador Electron nem alteração de versão de distribuição `0.2.0-alpha.48`. A homologação deste recorte comprova **apresentação, navegação e texto persistido**, não execução autônoma GPT, testes de produção ou deploy do Achegue-se.

### S3.b — três colunas e relatos MCP no aplicativo (main e Host comprovados — 24/11/2026)

**Decisão:** a sidebar do projeto já é a primeira coluna. Não criar outra. A segunda coluna deve ser a **conversa operacional**, apresentando o que o GPT informa durante análise, edição, testes e entrega; a terceira deve ser o **inspetor** com abas Editor, Prévia e Evidências. Esta é a nova área principal de Trabalho ao vivo, não uma tela duplicada de administração.

- **SSOT e autoria:** mensagens só aparecem depois de submissão explícita pelo GPT em `forge_work_progress`, com Task claim legítimo, geração e recibo idempotente. Os textos Markdown (até 2.000 caracteres por evento) já existem em `events.payload`; `project_activity.workUpdates` expõe um resumo seguro, isolado por projeto/Task e com paginação por `beforeUpdateSeq`. **Sem nova tabela, segundo banco, provedor, ferramenta MCP, agente ou executor.**
- **Limite de identidade:** esses registros são **relatos declarados**, não cópias automáticas da conversa ChatGPT, nem mensagens de um GPT Run atestado. As evidências de arquivo/processo continuam nas ferramentas de recibos; uma mensagem "salvo" não comprova escrita física.
- **Painel central:** apresenta os relatos persistidos por Task em ordem temporal, preservando títulos, negrito, listas e código básico por criação de nós DOM sem `innerHTML` ou execução de HTML remoto. Botão consulta relatos anteriores com cursor, sem enfileirar ações.
- **Inspetor direito:** editor compartilhado preservado (revisão CAS, dirty, SHA), evidências e preview opcionais. Preview só aceita `index.html` validado pela autoridade de workspace do Forge, com revisão/hash verificados; roda em `iframe sandbox=""` e CSP restritiva. **Não assumir localhost/host do produto nem carregar URL arbitrária**. A edição dedicada pode não ter preview até existir artefato/host aprovado.
- **Interação:** o GPT opera pelo Forge MCP; o App apenas acompanha e mostra, com controle do usuário sobre navegação automática. Enviar prompt do App ao GPT Web exige um canal de entrada autenticado e comprovado; até lá, o App não simula resposta nem envia mensagens por conta própria.
- **Gates:** validar CI dos consumidores `forge-app`, `forge-git` e contratos; testes do cursor, isolamento, payload seguro, regressão do editor e preview; fazer E2E real de publicação `work_progress` pelo Forge MCP → atualização visual no Host, mantendo **1 Host/1 janela**. Não declarar implantado antes da prova física.

### Aceitação física S3.b — 24/11/2026

**Código integrado:** PR [#26](https://github.com/ordaxsystems/forge/pull/26), commit `efb2d89cd7ffd2242182ab40ed36d2ad398276f9`; correção de acompanhamento e rolagem via PR [#27](https://github.com/ordaxsystems/forge/pull/27), commit `554a7cdc4594a29bf5f5e01bdf6655021755d185`. Em ambas as PRs, os três jobs oficiais `forge-app`, `forge-git` e `edition-contract` passaram. Suíte local do bootstrap Forge: **52/52 aprovados**; checagem `check-source.mjs` sem erros; testes adicionais do acompanhamento: **5/5 aprovados**.

**MCP real, sem simulação:** `forge_work_progress` publicou, sob claim exclusivo da mesma Task Achegue-se, dois textos distintos: (1) explicação de antes/depois da correção de `Salvador, BA` e (2) resultado dos testes de localização 4/4 e TSX. Recibos de Work progress `command_dd2df6d4-301c-45a0-bfac-029d16613391` e `command_dc1da044-af2a-4699-9a88-ec2abe068b25`. Um terceiro relato registrou a aceitação visual com `command_94b57237-33c3-4132-91c1-582bdb7e7fd8`. Todas as mensagens foram recuperadas pelo mesmo `project_activity.workUpdates` com sequência histórica. O claim utilizado para a demonstração foi **liberado** ao final. Não houve Git, escrita nova ou publicação do produto Achegue-se nesta fase de UI.

**UI física:** depois de atualizar a `main`, o Host foi reiniciado pelo launcher canônico. O navegador verificou os dois textos MCP na **coluna central** e, no inspetor direito, o rascunho verdadeiro `TerritoryBusinessDetail.tsx` na revisão **7 salva**. Em viewport 1650×930, sidebar **252px**, coluna central **697px** e inspetor **631px**, lado a lado. A aba Prévia abriu com `iframe sandbox=""`; nenhum host externo/local presumido foi acessado. Após PR #27, a lista começou na última mensagem (distância inferior de rolagem zero), e permaneceu no início após uma atualização quando o usuário havia rolado manualmente para cima. Verificação física final: `FORGE_THREE_COLUMN_E2E=PASS`, **1 Host, 1 janela**, Forge MCP conectado.

**Limites e próximo contrato:** o painel expõe **relatos declarados via MCP**, não uma transcrição automática deste ChatGPT; não recebe prompts do usuário para submetê-los ao GPT Web sem conexão autenticada própria. Implementar canal autenticado de entrada e resposta (com recibos e provas da origem), antes de apresentar o app como conversa GPT de ida e volta. Para live preview do produto, usar somente host/URL verificados, controle explícito e isolação; nunca inferir localhost/porta. Um recibo histórico de processo `repository_process_start` permanece `uncertain` e não foi repetido nem conciliado implicitamente.

### Aceitação física S3.c — cabeçalho compacto e altura integral (24/11/2026)

**Implementação:** PR [#28](https://github.com/ordaxsystems/forge/pull/28) integrada à `main` no commit `bb89280110a66f9284638d651ac67c13b89a2e30`. `apps/forge npm test`: **52/52 PASS**; `check-source.mjs`: **PASS**; `git diff --check`: **PASS**. Os gates oficiais `forge-app`, `forge-git` e `edition-contract` passaram.

**Decisão UI:** manter a sidebar existente como coluna do projeto. No modo **Trabalho ao vivo**, o topo é um único cabeçalho compacto com projeto/área, estado persistido de apresentação MCP e controles **Seguir navegação do GPT** e **Seguir arquivo**. O cartão introdutório redundante foi removido, assim como seu CSS legado. **Conversa de trabalho** e o inspetor **Editor / Prévia / Evidências** usam toda a altura abaixo do cabeçalho; outras views mantêm o layout de painel convencional. Em telas estreitas, controles e painéis continuam responsivos.

**Aceitação DOM no Host físico** (1650 × 930, navegador de inspeção temporário encerrado após o teste): início das duas colunas era **278px** do topo antes e passou a **58,5px**, cabeçalho termina em **48,5px**. Sidebar do projeto: **252px**; conversa: **712,94px**; inspetor: **645,05px**. O app apresentou os relatos MCP reais, o arquivo verdadeiro `TerritoryBusinessDetail.tsx` na revisão 7 salva e o iframe de prévia `sandbox=""`. Testes de rolagem manual e acompanhamento, alternância para **Visão geral** (modo compacto desligado) e retorno para **Trabalho ao vivo** (reativado) passaram: `FORGE_THREE_COLUMN_E2E=PASS`.

**Ciclo de inicialização:** o launcher canônico foi usado para reinicializar. Na leitura inicial, a porta esperada do Host mudou; uma inspeção posterior encontrou a nova porta em **52286**. Após recuperar a instância Node única com os argumentos canônicos, a UI foi reaberta pelo launcher `-NoHostStart`, sem criação de segundo Host. Estado final comprovado: **1 listener Host 127.0.0.1:52286, 1 janela Forge Achegue-se, HTTP 200, Forge MCP online e checkout `main` limpo**. Não inferir indisponibilidade apenas porque uma porta efêmera mudou. Os logs de inicialização não registraram erros.

**Fora de escopo:** nenhuma nova edição de código, commit ou deploy do produto Achegue-se; continua sem canal autenticado de solicitações GPT de ida e volta no app e sem preview do servidor vivo do produto. O recibo antigo `repository_process_start` permanece incerto e não foi repetido.

### S3.d — entrada local de solicitações e resposta MCP (24/11/2026)

**Código:** PR [#29](https://github.com/ordaxsystems/forge/pull/29), commit `084f1c8d7a37f6f33bd920c2d35a9989ec9b92ec`, integrada à main. Suíte Forge **54/54 PASS**; `check-source.mjs` e `git diff --check` aprovados; gates oficiais `forge-app`, `forge-git`, `edition-contract` aprovados.

**Entrada no aplicativo:** formulário **Escrever para a Task**, exibido no centro do Trabalho ao vivo quando existe Task selecionada. Método `forgeUserNoteCreate` exclusivo da sessão HTTP do Host Forge Achegue-se, não anunciado como ferramenta MCP. Validação de Task/projeto, tamanho de entrada e `requestId`; recibo idempotente na SQLite existente. Grava evento `forge.user_note.recorded` com origem `forge_local_user_note`; nenhuma inserção no transcript de prompts, nenhum GPT Run, claim, novo banco, processo ou alteração de arquivos.

**Leitura e resposta:** a leitura `forge_project_activity` via Forge MCP retornou a anotação de teste marcada `[E2E_FORGE_INBOX_20261124]`, Task `task_03d8978f-848d-4b70-8f37-c02b2a4c205d`, evento **124**. O GPT desta sessão leu essa anotação e publicou a resposta na mesma Task usando `forge_work_progress`, evento **127**, recibo `command_921e75b2-dd3d-4ee0-aed0-1032c4e83564`; claim de teste liberado por `command_45a1fb9c-183a-48d3-bd90-ff7a74363534`.

**Aceitação física E2E:** Host único e janela Forge reabertos pelo launcher canônico. O navegador verificou, no mesmo painel, `Você · Forge App` e `Relato da Task · Forge MCP` como registros distintos, com ambos os textos reais. `FORGE_ROUNDTRIP_UI={user:true,reply:true,count:17}`, `FORGE_USER_NOTE_E2E=PASS` e `FORGE_THREE_COLUMN_E2E=PASS`. A anotação foi enviada **uma só vez**; primeiro verificador produziu um falso negativo porque aferiu o botão depois que a UI o desabilitou durante a gravação. O diagnóstico foi corrigido e repetido sem reenviar a nota; os recibos e a leitura confirmaram a escrita original.

**Limite irredutível:** trata-se de **entrada humana local e resposta explícita do GPT via MCP**, não de uma sessão ChatGPT automaticamente iniciada ou notificada pelo aplicativo. A automação real exige uma ligação autenticada com um provedor/chat existente e uma política de consentimento/entrega que não foi implementada. O preview do host vivo Achegue-se permanece indisponível sem origem atestada. Nenhum commit nem deploy do produto Achegue-se foi feito nesta rodada.

### S3.e — respostas explicitamente vinculadas à entrada da Task (24/11/2026)

**Contrato:** o `work_progress` já existente aceita `replyToSeq` opcional **somente quando `kind=result`**. O Core confirma, na mesma transação e sob claim da Task, que o `replyToSeq` aponta para um `forge.user_note.recorded` da própria Task e projeto; bloqueia referência estrangeira e resposta final duplicada. A resposta carrega o vínculo no evento `forge.work_progress.recorded`, sem nova tabela ou ferramenta MCP. Um relato genérico, mesmo posterior, **não** responde automaticamente ao pedido.

**Projeção e interface:** `project_activity.workUpdates` identifica `replyState:pending|answered` para as entradas do usuário e `replyToSeq` para respostas; `project_activity.userNoteInbox` agrega os pedidos ainda não respondidos pela mesma fonte SQLite. O painel central distingue **aguardando resposta vinculada** de **resposta vinculada pelo Forge MCP** e informa quantos pedidos do projeto continuam pendentes. Status de resposta declarada não comprova commit, execução, envio automático ao ChatGPT ou identidade verificada de um GPT Run.

**Integração e gates:** PR [#30](https://github.com/ordaxsystems/forge/pull/30) integrada à `main` no commit `10d059a5af8f3896196898247ae62c4f8eb05034`. `apps/forge npm test` **56/56 PASS**, incluindo isolamento cross-Task/cross-project, idempotência e rejeição de respostas duplicadas. `check-source.mjs` e `git diff --check` aprovados; gates oficiais **forge-app, forge-git, edition-contract aprovados**.

**Preview do produto:** o Forge conhece a identidade do repositório Achegue-se, mas seu catálogo atual informa `ownerVerified:false`, `repositoryAccessGranted:false` e `executionAuthorized:false`. Existe também um recibo antigo `repository_process_start` com estado `uncertain`. Portanto, nenhum servidor do Achegue-se deve ser iniciado por ferramentas externas, nem carregado a partir de uma porta presumida. A evolução do preview exige origem/execução atestadas pelo Forge Owner, sem contornar essa verificação.


**Aceitação física S3.e:** Host Forge Achegue-se reinstanciado pelo launcher canônico na nova `main`, com **1 Host e 1 janela**, porta efêmera verificada **61353**. O Forge MCP publicou `forge_work_progress(kind=result, replyToSeq=124)`, recibo `command_e8a44b1f-c4f5-46b0-8450-cc8d11edae6d`, gerando o evento **133**. `forge_project_activity.userNoteInbox.pendingCount` passou de **1 para 0**, e a solicitação original **124** passou de `replyState=pending` para `replyState=answered`, com `replySeq=133`. O verificador DOM mostrou a solicitação na coluna central com rótulo **Resposta vinculada pelo Forge MCP**, contagem **nenhuma solicitação pendente**, editor original preservado e layout de três colunas. `FORGE_INBOX_STATUS_E2E=PASS`, `FORGE_USER_NOTE_E2E=PASS`, `FORGE_THREE_COLUMN_E2E=PASS`. Nenhuma nova solicitação de teste foi enviada e nenhum arquivo do produto Achegue-se foi modificado.

**Claim de teste:** a aquisição do claim da mesma Task (geração 16) foi verificada, mas a ferramenta de liberação foi bloqueada pelas configurações de segurança da plataforma. Consulta posterior mostrou `claimState=occupied`, leaseUntil `2026-11-24T09:30:19.078Z`. **Não declarar claim liberado** nem repetir a liberação por outro meio para contornar o bloqueio. Reconciliar somente por ação autorizada ou aguardar expiração natural da lease, sem iniciar trabalho concorrente na Task.
