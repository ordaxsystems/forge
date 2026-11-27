# Forge Canvas — contrato vigente

Revisão 25/11/2026. Subordinado à [arquitetura](ARCHITECTURE.md). Um Canvas, um editor, um Host e um processo DEV supervisionado. Não é outro produto nem um writer.

## 1. Conexões e responsabilidades

GPT usa Forge MCP para apresentação, leitura, documentos compartilhados, testes e processos. Core persiste estado e publica eventos. Host verifica listener Owner do processo e serve /preview/live. Wrapper isola o iframe do produto com credentialless e sandbox; CSP e origem exata. Adaptador Vite do Forge somente em serve/development, integrado ao processo DEV; não entra em build de produção. Achegue-se é owner de seu frontend, rotas e dados. Forge é owner do protocolo, interface e testes do Canvas.

## 2. Navegação e seleção

project_presentation_set(view=preview, previewPath=/ba/salvador) persiste o cursor canônico. Rota ASCII absoluta, até 240 caracteres, sem URL, query, fragmento ou segmentos relativos. A UI só muda iframe quando processo/rota mudam ou usuário atualiza. Rótulo de rota solicitada não prova rota observada.

Seleção manual: Selecionar elemento ativa overlay, impede clique de negócio e retorna tag, rota, referência candidata. Reconhece data-component-path/line/name, data-component-id e data-lov-id existentes, sem outra instrumentação. Referência inválida vira null; não inventar arquivo. Usar na solicitação adiciona contexto ao rascunho da Task ativa; confirmação por stageId idempotente, escopo exato, sem envio GPT automático. Rascunho de solicitação é efêmero; pedido registrado é persistido.

## 3. Inspeção automática

Quando publicado na tools/list da conexão ativa, app_ui_inspect retorna o shell real reportado pelo browser, sem confirmação por aba no DEV autorizado. O Core solicita pelo SSE existente e recebe resposta HTTP da mesma sessão; exige uma aba inequívoca e leitura nova. A extensão b749591 acrescenta canvas: wrapper solicita ao adaptador DEV os elementos visíveis (até 80), tag, rota, componente, fonte candidata, linha e retângulo. Resposta vinculada a nonce, frame, origem, projeto, Task e processo atual; Host revalida listener. Ausência retorna null, nunca DOM inventado. Não transmite valores de campos, storage, cookies, texto do usuário ou pixels. Nenhum novo tool ou grant. Metadados não são prova de fonte nem autoridade de escrita. A revisão SHA-256 inclui o shell e o Canvas validado; mudança do processo invalida os metadados anteriores. O contrato forge.canvas.inspection/2 retorna a rota observada e dimensões reais do viewport, inclusive sem elementos. Retângulos são relativos ao viewport; exige dimensão positiva e interseção com a área visível. Exclui elementos ocultos por CSS, incluindo opacidade de ancestral quando suportada por checkVisibility. Não comprova ausência de oclusão por outros elementos nem pixels. O indicador truncated só é verdadeiro se houver mais de 80 candidatos válidos. A versão anterior não é aceita: ativar Host e adaptador conjuntamente. Se a operação não estiver na tools/list, não a despachar; usar outra superfície de inspeção explicitamente autorizada ou registrar a limitação.

## 4. Edição e UI

Fluxo: identificar elemento; confirmar fonte por READ; abrir repository_document_open; aplicar lotes CAS com repository_document_apply; observar eventos; salvar repository_document_save com revisão, HEAD e SHA esperados; confirmar readback e testar HMR/DOM. Rascunho e eventos ficam no SQLite canônico. Não editar diretamente o checkout. Sem auto-replay de resultado incerto. UI separa Task ativa do arquivo fixado; Seguir arquivo e Seguir navegação são preferências. Rascunhos humanos isolados por Task; atualização tardia não afeta outra Task. Canvas adaptável, mobile 390px, tablet 768px; proporção ajustável, modo expandido, empilha quando estreito. A superfície vazia do Canvas usa o motivo tipado do Host para diferenciar processo ausente/ambíguo, falhas de processo/porta, vínculo alterado, escopo indisponível e falha de transporte; razões desconhecidas aparecem como não verificadas sem exibir códigos brutos. Nenhum estado de erro abre o preview.

## 5. Gates atuais

| Gate | Critério e estado |
| --- | --- |
| C1 | Rota real /ba/salvador no Canvas: prova física aprovada. |
| C2 | Seleção/isolamento: Chrome fixture aprovado; shell operacional automático aprovado; extensão de inspeção Canvas b749591 aprovada em fixture, pendente ativação/prova real. |
| C3 | Dois lotes persistidos, disco intacto antes de save, CAS, readback, DOM atualizado no mesmo iframe: fixture aprovada. Fixture anterior com polling substituída por Vite 7.3.8 real: HMR confirmado por callback, identidade de boot preservada, mesmo iframe. Seleção/edição/HMR do Achegue-se operacional ainda pendentes. |
| C4 | Build real de produção da fixture sem adaptador DEV aprovado; estabilidade prolongada, recuperação, latência e build do produto ainda não homologados integralmente. |

Provas recentes: ce579fc 21/21 + Chrome; 1126ce2 21/21 + Chrome sem aprovação por aba (request f98ec907-e5a9-41fc-92ea-80d4ae4313e4); b749591 19/19 (57b59294-6295-4ae3-b197-c83f0ca3d27d), Chrome Canvas inspect PASS (03ad1fc5-17f3-4566-9db9-0a35b4ee4a49). Shell operacional revisão 8b5fb2bc confirmado. Revisão 2: 24/24 testes e Chrome fixture PASS, request 68b26bb8-1328-48e9-8d40-3d8d4d800fc1; comprovados rota, viewport e exclusão de componente invisível. Prova HMR e build de produção da fixture com Vite 7.3.8: request 99973954-ecf1-41ea-9df1-b4dc5d1e031e, exit 0, VITE_PRODUCTION_ADAPTER_ABSENT=PASS, PHYSICAL_CHROME_CANVAS_EDIT=PASS e log hmr update /main.js. Vite instalado apenas em diretório temporário via cache offline, sem dependência nova do Forge ou alteração do Achegue-se. O script canônico de aceitação recebe executável Chrome e caminho absoluto do módulo Vite isolado; não tem fallback de polling. Pendente ativação conjunta e prova operacional do produto. Ativação e recuperação seguem arquitetura seção 6. Histórico de tentativas e commits anteriores no Git. Não declarar entrega nem publicação antes de prova atual.


### Diagnostico operacional do preview
O Owner PROCESS retorna a causa observada de indisponibilidade (sem processo vivo, multiplos candidatos, processo encerrado, listener nao pertencente ao filho, listener nao verificavel, escopo alterado ou verificacao indisponivel). O Host projeta somente codigos conhecidos, sem caminhos ou erros privados, e a UI distingue falha de transporte de resultado Owner negativo. Nenhuma causa concede acesso ou autoriza inicio automatico. Validacao: 34/34, recibo 44cdcdca-3ef5-4a7b-b85d-a20c005c8e7e, incluindo listener fisico Windows. Ativacao requer reinicio coordenado do Host.

### Alterações físicas de documentos pelo MCP

A ferramenta pública `repository_document_save` aceita `action: save` (padrão), `remove` ou `move`. A movimentação exige `destination` relativo ao mesmo repositório, inexistente. Exclusão e movimentação exigem documento aberto e limpo, revisão exata, SHA-256 de origem, Git HEAD e claim ativo, com a autoridade Owner existente. Não há ferramentas públicas adicionais nem expansão do catálogo dedicado de 64 ferramentas.

Os recibos internos distinguem escrita, exclusão e movimentação. Uma movimentação comprova ausência da origem e SHA-256 do destino no mesmo recibo; a aceitação de integração exige ambos os caminhos declarados e verificação Git e física. A recuperação de solicitação não repete o efeito. O evento canônico de remoção impede que recibo já reconciliado consuma um documento posteriormente reaberto. Efeitos parciais ou incertos exigem reconciliação, nunca repetição automática.

A interface lê os mesmos recibos e eventos SQLite e diferencia escrita, exclusão e movimentação. A notificação solicita nova leitura, sem afirmar execução GPT ou publicação remota. A movimentação física usa criação exclusiva do destino por hard link e remoção da origem; não é uma transação atômica entre os dois caminhos e não substitui destinos existentes.

### Verificação local mais recente (26/11/2026)

No checkout `dev/forge-canvas-local` em `4b7887ce`, a checagem `check-source.mjs` concluiu com código 0 (recibo OrdaX `e5d89faa-0224-4b69-ad33-8e832a8d26a6`). Os testes direcionados de workbench/narração/layout passaram 13/13 (`cb10d5da-53b5-4dbc-8622-cd8919ce3e2e`) e Canvas seleção/drafts passaram 7/7 (`e1acd3c4-9fac-47c4-9a3a-db73a0ae8784`). Estas são evidências locais de fonte e fixtures. A inspeção física do app OrdaX Forge `0.2.0-alpha.42`, restaurado pelo OrdaX de uma janela minimizada, capturou a UI em 1500×920 (recibo `92d717f1-002f-4895-a28f-ad42c80ca2f0`): painel do projeto OrdaX OS, uma tarefa e quatro repositórios; a própria UI informa que o catálogo não concede permissões. Essa instância está online, mas não selecionada, e a captura não comprova o Achegue-se. A instância selecionada `Forge Achegue-se` `0.2.0-alpha.48` foi reativada e o catálogo live está documentado em [FORGE-MCP-HOMOLOGATION.md](FORGE-MCP-HOMOLOGATION.md).

### Tentativa de inicialização física DEV (26/11/2026)

O launcher open-edition-ui.ps1 -Edition acheguese falhou com forge_edition_host_start_unconfirmed (OrdaX request 5cd79467-e977-472f-b7ce-fa0009aa976a). O filho start-host.mjs da própria tentativa, PID 5740, abriu o listener local 127.0.0.1:57325, mas POST /api/session não retornou bytes e expirou em 5 s. O launcher não chegou à etapa de abrir a UI. Depois de conferir o PID, executável e edição dos argumentos, o processo sem resposta foi encerrado. Essa tentativa não iniciou Host nem comprovou operação no produto.

### Recuperação e nova validação do launcher (26/11/2026)

O segundo teste revelou que `Get-Command node.exe -CommandType Application` retornava dois executáveis na PATH; o acesso direto a `.Source` produzia `Object[]`, rejeitado por `Start-Process -FilePath`. O launcher agora escolhe o primeiro resultado válido como string escalar e inicia `start-host.mjs` com `-WindowStyle Hidden`. Um teste focado de `forge-live-workbench.test.mjs` passou 1/1 e o parser PowerShell aceitou o arquivo.

A execução canônica sem `-NoHostStart` concluiu com `FORGE_EDITION_UI_OPENED=http://127.0.0.1:54072`; fechou somente a janela dedicada stale identificada do mesmo perfil. Há um único Host `start-host.mjs --forge-edition=acheguese`, PID 14452, listener `127.0.0.1:54072`. `POST /api/session`, `projects_list` e `GET /` retornaram HTTP 200; a resposta listou somente Achegue-se. A janela Chrome `Forge Achegue-se` está aberta (PID 14124; handle 4851950). O helper de captura visual do Windows expirou duas vezes; a janela foi confirmada por metadados do processo, sem prova de pixels. Nenhum arquivo do produto foi lido ou alterado por fora do Forge MCP.

### Revalidação após atualizar schema live (26/11/2026)

`forge-project-page-task-links.test.mjs` passou 3/3, incluindo rejeição sem seletor/com ambos e leitura nos dois sentidos; `check-source.mjs` passou. O catálogo agora anuncia no schema `oneOf` que `forge_project_page_task_links` aceita exatamente `pageId` ou `taskId`, nunca ambos. Após shutdown normal via `/api/shutdown` (HTTP 202) e novo início pelo launcher canônico, há um único Host oculto, PID 624, em `127.0.0.1:60058`; `/api/session`, `projects_list` e `/` responderam 200. A janela Chrome `Forge Achegue-se` foi reaberta (PID 2448; handle 1050262). Forge MCP alpha.48 voltou online com 42 ferramentas e novo digest `d601e02d29d632e6a1978929aacbad33823f5ec77711eb2e96ed08e4ef479f5f`. Consultas live com exatamente um seletor retornaram o vínculo canônico esperado. Captura de pixels continua pendente porque o helper expirou duas vezes; não se declara homologação visual completa.

### Inspeção física do Workbench e editor compartilhado (26/11/2026 14:57 UTC)

A janela Chrome dedicada `Forge Achegue-se` foi localizada de forma inequívoca e capturada em 1920×1080 pelo fluxo Computer Use baseado em `@oai/sky`. A UI real exibiu o Workbench em dois painéis, a Task “Evolução contínua do Achegue-se pelo GPT e Forge MCP”, 30 registros persistidos, o checkpoint atual expandido e o editor compartilhado com `vite.config.ts` salvo na revisão 1. O controle de largura indicava 60%; navegação e seleção indicavam Trabalho ao vivo. O host continuava em `127.0.0.1:60058`. A captura anterior que falhou duas vezes foi recuperada por outro meio autorizado; esta inspeção pontual não salvou imagem/recibo durável. Navegação e maximize/restore foram testados depois, com limites registrados abaixo; Canvas, mobile estreito e reconexão seguem pendentes.

A chamada MCP auxiliar `forge_app_ui_inspect` retornou `Unknown Forge tool` e o nome não aparece em tools/list na edição alpha.48; portanto a inspeção pela superfície MCP continua indisponível nesta instância. A captura Windows valida a interface visível, sem alterar o estado do Achegue-se. Nenhum arquivo de produto foi lido ou alterado fora do Forge MCP.

### Navegação e maximize/restore físicos (26/11/2026)

A navegação visual foi exercitada em sequência: Workbench → Pages → Workbench. Pages carregou a lista real com uma Page, “Forge Achegue-se — Integração e Validação”, revisão 17; o retorno ao Workbench preservou a Task e o editor compartilhado na revisão salva 1. Os cliques só alteraram a apresentação local.

Maximizar/restaurar foi testado: a janela restaurada mediu 931×1013; o Workbench empilhou Atividade acima do Editor e manteve navegação, checkpoint e arquivo abertos. Depois, a janela foi redimensionada fisicamente para 768×1013 (viewport Chrome 767×981). Antes da correção responsiva, a inspeção DOM/CSS mediu `.app-shell` em duas colunas (205px + 562px), mas a regra genérica `orchestrator-focus` colocava `.chat-column` na coluna 1, deixando o dashboard comprimido em 205px e a segunda coluna vazia. A regra genérica se aplicava até 820px e conflitava com o modo dedicado.

Correção local em `ui.css`: entre 621px e 820px, o modo dedicado mantém o trilho de projeto à esquerda, a `.chat-column` na coluna 2 e uma única linha de altura integral. Após recarregar e aguardar a hidratação do Forge MCP, a captura física mostrou a navegação na lateral e o dashboard utilizável na coluna principal; Atividade e Editor ficaram empilhados, sem sobreposição visível. A Task canônica voltou a aparecer e `vite.config.ts` reabriu salvo na revisão 1. O Workbench manteve 30 registros e nenhuma solicitação pendente. O teste local dirigido passou 19/19, `check-source.mjs` e `git diff --check` passaram. A janela voltou a maximizada. Naquele ponto, mobile até 620px, Canvas do produto, resize do painel e reconexão ainda não tinham prova física. Não foi salva captura ou recibo visual persistente; a inspeção e a recarga não alteraram o produto Achegue-se.

### Viewport mobile (26/11/2026)

Com a janela física de 768×1013 e zoom Chrome em 150%, o DevTools mediu viewport CSS de 511×654 e confirmou `max-width:620px`. `.app-shell`, trilho e dashboard ocuparam toda a largura de 511px; `document.documentElement.scrollWidth` e `document.body.scrollWidth` também mediram 511px. A captura mostrou o Workbench em uma coluna e navegação interna rolável, sem overflow horizontal do documento. Task da missão, `vite.config.ts` salvo na revisão 1 e 30 registros persistidos permaneceram visíveis. Zoom restaurado para 100% e DevTools fechado. Foi adicionada asserção do CSS mobile no teste `forge-live-workbench`; a regressão focal passou. Esta é uma prova do layout CSS no viewport estreito, não um teste em aparelho físico; Canvas do produto e reconexão continuam pendentes. Resize físico do painel está registrado na seção seguinte. Nenhuma escrita no Achegue-se ocorreu.

### Foco e resize do painel (26/11/2026)

Na janela maximizada em 1920×1080, o botão `Expandir` alternou para `Restaurar`, ocultou Atividade e ampliou o editor; ao restaurar, os dois painéis reapareceram. O divisor acessível `Largura do Canvas em porcentagem` aceitou 60→68, e a coluna do editor aumentou visivelmente; 60% foi restaurado. Task, arquivo `vite.config.ts`, revisão 1 e scroll/seleção do conteúdo permaneceram intactos. Nenhum screenshot/recibo visual durável foi salvo. A inspeção não alterou o código do produto Achegue-se.

As abas internas Canvas, Evidências e Editor foram abertas em sequência e a UI retornou ao Editor. Canvas mostrou “Aguardando o servidor DEV” e “Preview indisponível no escopo deste projeto”; clicar em “Verificar conexão do preview” preservou o bloqueio, sem iniciar processo ou alterar grants. Evidências mostrou atividade persistida e marcou “Último relato da Task — não verificado”, coerente com a distinção entre checkpoint e prova de arquivo. Editor continuou em `vite.config.ts`, revisão salva 1. Não houve alteração de código, Task ou produto nesta navegação.

### Reidratação do cliente (26/11/2026)

Depois de recarregar a página da janela Chrome dedicada do Forge (`http://127.0.0.1:60058/`), a UI reidratou o Workbench, a Task existente, 30 registros, nenhuma solicitação pendente e o rascunho `vite.config.ts` na revisão salva 1. O snapshot pelo Forge MCP confirmou `revision=1`, `savedRevision=1`, `dirty=false` e `filesystemEffectVerified=false`.

Esta prova cobre o reload do cliente/renderer com o mesmo Host e sessão MCP, não restart do Core/Host nem reconexão OAuth. Na aba Canvas, o Forge mostrou “Aguardando o servidor DEV” e “Preview indisponível no escopo deste projeto”; nenhum processo foi iniciado. A inspeção física não salvou screenshot durável e não alterou o Achegue-se.
