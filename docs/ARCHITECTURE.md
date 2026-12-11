# Forge — arquitetura e funcionamento canônicos

Revisão 26/11/2026. Referência normativa de funcionamento para usuários, desenvolvedores e IA. Schemas, código e testes definem o contrato executável; estado operacional vem de catálogo, Git e recibos atuais. Histórico no Git, não em instruções concorrentes.

## 1. Produto e conexões

Forge é ambiente persistente de trabalho e desenvolvimento assistido por GPT, independente de ChatGPT Spaces. Space lógico = Project. Edições são composições do mesmo código com perfil/projeto isolado, não forks nem bancos por conversa. Achegue-se e OrdaX OS permanecem em seus repositórios. O próprio Forge tem a edição `forge` (projeto Forge, repositório `ordaxsystems/forge`, SQLite `forge-forge.sqlite`): trabalho de desenvolvimento do Forge é registrado nela, nunca na edição de um projeto atendido.

O contrato de trabalho das IAs (F0) tem fonte versionada em `docs/FORGE-UNICO-CONTRATO.md`; os `AGENTS.md` dos repositórios apontam para ela.

O Forge é o owner do catálogo de ferramentas Forge, da semântica de Projects/Tasks, dos claims, CAS e recibos de domínio. **Forge MCP é a interface oficial de trabalho do App Forge**, com um único catálogo e uma única Store. O produto oferece dois transportes para o mesmo contrato: (1) a única entrada pública para ChatGPT em `https://mcp.ordax.com.br/mcp`, com OAuth/Platform e projeção tipada do catálogo Forge App; (2) o transporte local stdio/loopback para clientes no computador do Owner. No Host local, `--forge-local-only` identifica o Owner pelo SID do Windows, mantém bearer efêmero em RAM e não cria sessão Product OAuth, não chama Supabase e não inicia gateway remoto. Os dois transportes não criam outro servidor, catálogo, Store ou executor. O armazenamento de Tasks, a política de domínio e os recibos continuam sob o Forge App/Store, não no Runtime/Platform.

| Entrada | Quem usa | Transporte | `ingress` do registro |
| --- | --- | --- | --- |
| ChatGPT público | GPT no ChatGPT | Única entrada pública Forge MCP, OAuth/Platform; projeção tipada do catálogo Forge App | `remote_gateway` |
| Owner-local | agente/CLI do Owner na própria máquina | `127.0.0.1` com bearer efêmero em RAM, SID do Windows e arquivo `<perfil da edição>/owner-local-mcp.json` enquanto o Host roda | `owner_loopback` |

Não registrar um segundo servidor Forge MCP público no ChatGPT nem criar outro endpoint/versionamento para a mesma jornada. Clientes MCP locais (Claude, Codex, Cursor, VS Code) conectam por `scripts/forge-mcp-stdio.mjs`, que apenas relaia JSON-RPC para a entrada Owner-local. O agente do Owner no terminal usa `scripts/forge-pen.mjs`. Esses relays não implementam regra de negócio: autoridade, grants, Task claims e verificação continuam nos owners canônicos. Configuração do cliente local, com o Forge aberto pelo launcher do Owner:

```json
{"command":"node","args":["<raiz do forge>/apps/forge/product/scripts/forge-mcp-stdio.mjs","--edition","acheguese"]}
```

```mermaid
flowchart LR
  GPT[GPT no ChatGPT] --> Platform[Forge MCP público / Platform OAuth]
  Platform --> Adapter[projeção tipada do catálogo Forge App]
  Cliente[Cliente MCP local / agente do Owner] --> Stdio[forge-mcp-stdio / forge-pen]
  Stdio --> Loopback[Owner-local MCP 127.0.0.1]
  Loopback --> MCP
  Adapter --> MCP[contrato e operações Forge]
  MCP --> Core[OrchestratorService]
  Core <--> DB[(SQLite da edição)]
  Core --> Owner[Owner ports: Git, documentos, processos]
  Owner --> Repo[Checkout do projeto]
  Owner --> DEV[Servidor DEV]
  Core <--> Host[Node Host / HTTP + SSE]
  Host <--> UI[Forge UI: trabalho, editor, Pages]
  UI <--> Canvas[Wrapper isolado]
  Canvas <--> DEV
  Maint[DEV local do Forge (Forge MCP opcional)] --> Host
```

## 2. Mapa de módulos

Caminhos relativos a apps/forge/product/ salvo indicação.

| Camada | Autoridade de código |
| --- | --- |
| Core e SQLite | src/store.mjs, src/orchestrator-service.mjs |
| Catálogo e validação MCP | src/forge-contract.mjs, src/orchestrator-mcp.mjs |
| Gateway | src/forge-remote-mcp-owner.mjs, src/forge-remote-gateway-client.mjs |
| Entrada Owner-local e clientes MCP | src/forge-loopback-mcp.mjs (composto em host/host-application.mjs e iniciado por scripts/start-host.mjs), scripts/forge-mcp-stdio.mjs, scripts/forge-pen.mjs |
| Registro ao vivo das chamadas | src/forge-owner-action-log.mjs, projetado por src/forge-project-activity-view.mjs e renderizado em desktop/forge-workbench-panels.mjs |
| Edição e isolamento | editions/<id>/edition.json na raiz; src/forge-edition-config.mjs, src/forge-dedicated-project.mjs; packages/edition-config apenas reexporta parser |
| Checkout, Git e processos | src/forge-edition-repository-catalog.mjs, src/forge-local-repository-owner-bindings.mjs, src/forge-repository-owner-read-port.mjs, src/forge-repository-owner-process-port.mjs |
| Host e UI | host/host-application.mjs, host/host-browser-server.mjs, desktop/host-browser-bridge.js, desktop/ui.js |
| Documentos e editor | src/forge-shared-documents.mjs, desktop/forge-shared-document-ui.mjs, desktop/forge-workbench-panels.mjs |
| Pages | src/forge-project-pages.mjs, desktop/forge-pages-ui.mjs; [contrato](SPACES-PAGES-ROADMAP.md) |
| Claims, apresentação, memória e continuidade | src/forge-work-claims.mjs, src/forge-project-presentation.mjs, src/forge-project-activity-view.mjs, src/forge-project-handoff-view.mjs, src/forge-project-memory-view.mjs |
| Canvas | src/forge-canvas-route.mjs, src/forge-canvas-selection.mjs, src/forge-canvas-vite.mjs; [contrato](FORGE-CANVAS.md) |
| Forge Git | apps/forge-git/ na raiz; consumidor, não executor/ledger paralelo |
| Forge MCP | Única entrada MCP pública do ChatGPT (ADR-033) e, separadamente, ferramenta de manutenção DEV. A projeção Forge encaminha apenas operações tipadas do catálogo Forge App; não duplica Store, Task authority, grants ou executor. Nunca é writer alternativo do Achegue-se. |

workspace.json de cada edição é mapa de referências para o repositório do produto, não cópia de seu estado. O Achegue-se possui suas próprias autoridades de rotas, módulos, lifecycle e capacidades.

## 3. Identidade e autoridade DEV

Reutilizar OAuth/Owner e grants reais existentes. Eliminar confirmações redundantes, inclusive autorização de leitura por aba. Não inventar acesso, conceder acesso cross-project por manifest ou copiar credenciais. Identidade do checkout, escopo, CAS, recibos, isolamento e integridade são invariantes técnicos, não aprovações repetidas. Produção tem política própria, ainda não homologada.

Node Owner Achegue-se compõe READ/WRITE/PROCESS do checkout autorizado. Browser não é autoridade de arquivos. Operações ordax_* não são herdadas pela edição Achegue-se. Perfil Windows protegido fornece a sessão existente. Uma instância e SQLite por edição; código compartilhado. Electron mantém suas portas nativas quando presentes.

## 4. Entidades e relações

| Entidade | Identidade e persistência |
| --- | --- |
| Project/Space | Project ID dentro do perfil; lab_projects |
| Task | Task ID no projeto; histórico, repositórios atribuídos, execução e evidências |
| Claim | Geração e token privado; uma concessão vigente por Task, não prova identidade do chat |
| Page | Page ID, Markdown, revisão/hash, histórico e vínculos com Tasks |
| Documento compartilhado | Projeto + Task + repo + caminho; base SHA/HEAD, rascunho, revision, savedRevision, eventos |
| Apresentação | Cursor persistido para Task, arquivo, view e rota; não concede grants |
| Recibo | requestId idempotente, commandId, operação e estado; lab_command_receipts |
| Processo | processId, Task, repo, HEAD e porta DEV declarada; listener não prova DOM |
| Memória | Contexto persistido, não substitui inspeção atual |

## 5. Operação da interface e do agente

Três colunas: navegação do projeto, conversa de trabalho, Editor/Canvas/Evidências. Usuário registra solicitação na Task; GPT lê pelo Forge MCP, sem envio automático pelo App. A apresentação MCP escolhe a Task quando informada; sem esse cursor, o Workbench restaura a Task de trabalho somente se houver exatamente uma Task `ready` no projeto. Com zero ou várias candidatas, não presume uma seleção. Rascunho humano não enviado é efêmero; rascunho de código é persistido no Core. Seguir arquivo/navegação são preferências, independentes do contexto da Task. Pages organizam conhecimento, não substituem Git nem efeitos.

Fluxo: descobrir instância/catálogo; ler handoff; retomar Task existente; claim; confirmar repo/HEAD e alterações; apresentar rota/arquivo; abrir documento; aplicar lotes CAS; salvar; readback, testes, resultado visual; progresso/evidência. Para alterações no Achegue-se, exclusivamente repository_document_* pelo catálogo Forge-owned exposto no Forge MCP público ou pela entrada Owner-local autorizada; nunca usar GitHub, terminal direto ou tools genéricas OrdaX como writer alternativo. Não repetir efeito incerto. O GPT mantém, pelas ferramentas Forge-owned projetadas no Forge MCP público ou pela entrada Owner-local autorizada, todo estado operacional relevante: Tasks, dependências, planejamento, progresso, Pages, documentação, decisões, memória, evidências e handoff. Atualiza registros estáveis após mudanças relevantes e antes da liberação da Task; não transfere manutenção rotineira ao usuário. O App apresenta e persiste os dados, sem iniciar trabalho autônomo. O painel Estado do trabalho deriva escopo, reserva, checkpoint, rascunhos e evidências das projeções já carregadas pelo editor; apresenta objetivo, DAG de Tasks, dependências e aceitação canônica usando a leitura work_plan já realizada pelo orquestrador, sem nova consulta ou novo armazenamento; não infere porcentagens, execução do GPT nem atribui recibos históricos do projeto a uma Task sem prova. O histórico apresenta a projeção project_activity já existente; os eventos do Core acionam atualização coalescida de Tasks, memória, evidências e Pages visíveis, preservando rascunhos humanos. O plano distingue candidatos do DAG de Runs de claimCandidates: a admissão reutiliza a política de claim, exclui reservas e efeitos pendentes, sem transformar claim em Run ou aceitação. Handoff conserva recibos históricos e distingue um efeito bloqueante de uma falha pré-spawn comprovada que não bloqueia nova reserva; nunca permite replay. A aceitação MCP-first de um marco exclusivo de validação exige contrato imutável declarado em work_create (repositório, HEAD, digest do comando), recibo nativo de processo exato concluído com código zero, checkout limpo antes e no aceite, grants vigentes e claim legítimo. work_accept usa o ledger existente e não fabrica Run; não certifica implementação, integração Git nem publicação. Tasks gerais existentes não podem ser reclassificadas para encerrar artificialmente. O mesmo work_accept suporta marcos delimitados de implementação local declarados na criação por integrationBaseSha, integrationPaths, validationRepository e validationArgv: exige recibos de escrita da Task no checkout/base exatos, ancestralidade Git, main local limpa, conjunto exato de paths alterados, blobs Git idênticos ao readback e processo de teste declarado concluído. Até 64 paths por marco, com leitura em lote no mesmo Owner/broker e recibos individuais. Se integrationRequireRemoteMain=true foi declarado antes do trabalho, o mesmo aceite exige leitura viva de origin refs/heads/main via Git e grants READ/PROCESS, HEAD exato, escopo revalidado e observação persistida; ref local origin/main não serve. A observação é histórica, não prova quem publicou, HEAD atual, deploy, ou qualidade semântica. Entregas multi-repositório usam Tasks por owner/repositório e dependências no DAG existente, sem aceite global artificial. A orientação executável vigente está em forge-executor-context.mjs; regras de autorização e recibos permanecem independentes. Seu FORGE_WORK_LOOP abre as instruções de `initialize` das duas entradas, para que qualquer cliente MCP conheça o ciclo (orientar, claim, ler, editar, executar, relatar) sem documentação externa.

Toda chamada `tools/call` das duas entradas é registrada como evento `forge.owner_action.recorded` na Task, com operação, alvo, resultado e saída real (terminal, diff, leitura), truncada e sem tokens. A projeção project_activity a expõe como entradas `kind:'action'` com `ingress`, e o Workbench as apresenta como cartões no feed ao vivo, distinguindo "via GPT" de "via agente local". Consultas de alta frequência (status, project_activity, repository_process_status) e work_progress, já visível como relato, ficam fora para não afogar o feed. O registro é observação derivada do recibo: não concede autoridade, não substitui lab_command_receipts e não prova efeito externo. Cada registro carrega `scope`: `project` quando a operação do catálogo recebe `projectId`; `forge` quando não recebe (status, saúde, lista de projetos, inspeção da própria UI, criação de projeto, leitura de recibo) ou quando o cliente MCP é manutenção do próprio Forge (`clientInfo.name` `forge-preview-supervisor`/`forge-host-watchdog`, definidos em `forge-activity-scope.mjs`). project_activity mostra em `workUpdates` só o trabalho do projeto e devolve o do Forge à parte em `forgeActivity`; eventos anteriores ao campo são classificados pela operação, sem reescrita nem exclusão. O Studio mostra a atividade do Forge no Painel geral, nunca dentro de um projeto, e uma reserva mantida sem trabalho recente do projeto aparece como "Reservado · sem ação recente", não como trabalhando.

O ciclo de trabalho segue o contrato F0 (`docs/FORGE-UNICO-CONTRATO.md`): entrar pelo Forge, reservar antes de mexer, trabalhar só no worktree da Task, atualizar a Task a cada mudança de estado e não deixar nada órfão.


## 6. Inicialização e recuperação

Na raiz do Forge, launcher de janela: `apps/forge/product/scripts/open-edition-ui.ps1 -Edition acheguese -NoHostStart`. Um checkout pode alimentar apenas o catálogo metadata com `-RepositoryRoot`; isso não concede leitura. Para primeira autorização READ, `-AuthorizeRepositoryRead` abre o seletor nativo de pasta e pede confirmação explícita do Owner para o `primaryRepository` da edição. O Host verifica que a pasta é a raiz Git e que `origin` corresponde à identidade exata antes de persistir o vínculo. Esse fluxo concede somente READ. WRITE e PROCESS continuam separados e usam, respectivamente, `-ApproveRepositoryWrite` e `-ApproveRepositoryProcess`; cada um exibe confirmação Windows própria com escopo, efeito e aviso de privilégios. `-RevokeRepositoryWrite` e `-RevokeRepositoryProcess` revogam somente a permissão correspondente. READ/WRITE/PROCESS podem ser solicitados na mesma inicialização, mas nenhum é inferido de outro: sem vínculo READ válido, a aprovação WRITE/PROCESS falha fechada. Toda alteração de grants exige Host parado; se já houver processo da edição, o launcher falha sem reiniciá-lo ou alegar que aplicou a escolha. Cancelar o seletor ou negar qualquer confirmação não inicia Host nem grava grant. Para um vínculo já aprovado, informar novamente o mesmo `RepositoryRoot` ao iniciar o Host; não reaplicar aprovações se o vínculo válido já existe. O launcher identifica edição e reutiliza Host/janela; fecha somente a janela dedicada obsoleta se a origem mudar. Um Core existente ainda sem listener é tratado como inicialização pendente: o launcher aguarda prontidão em vez de criar outro processo. Se o filho recém-iniciado sair, informa seu exit code; o lock de perfil continua sendo a autoridade final de instância única. A seleção de Node fixa um único caminho retornado por `Get-Command` e inicia o Host sem janela de console. Node mínimo 22.13; lock de perfil impede segundo Core.

Servidor DEV: iniciado pelo Forge MCP na Task, argv explícito e previewPort. Adaptador Vite recebe origem atual do Host e projectId. Mudança só de UI estática exige recarregar janela. Alteração no Core/adaptador em memória exige checkpoint, stop confirmado do Vite pelo Forge, shutdown autenticado, launcher canônico, catálogo novo e novo processo com origem atual. Restart preserva SQLite, não transfere propriedade do processo antigo. Não matar processos desconhecidos, duplicar servidor ou reconstruir sem necessidade.

## 7. Evidências e diagnóstico

Consultar forge_status, o catálogo e tools/list atual; project_handoff/work_get; command_get; repository_git_status; repository_process_status/logs. Só chamar app_ui_inspect, forge_app_ui_* ou forge_project_view_* quando o nome exato aparecer em tools/list na conexão selecionada; texto de discovery não publica ferramenta. Identidade, estado persistido, readback físico, teste, DOM e pixels são evidências distintas. Ausência/incerteza deve ser informada. Candidato local e instalação ativa são revisões distintas até prova.

## 8. Estado e aceitação

- Estado vigente em 07/12/2026: Forge `0.2.0-alpha.51`, main `1d84753` (merges #101 host_health/work_watch e #102 homologação P1). Catálogo do gateway: 42 ferramentas (25 read-only, 17 com efeito); contrato canônico: 100 operações. Homologação MCP (P1, 07/12/2026): 42 PARCIAL, 0 NÃO TESTADA, 0 APROVADA, 0 BLOQUEADA — ver FORGE-MCP-HOMOLOGATION.md.
- Host ao vivo: PID 19140, HTTP 200, versão .51, instância Achegue-se `5441123d-00f8-4707-b67d-6720f0e2ebf7`, presença `live`. Distribuição desabilitada (`distributionEnabled: false`); sem release.
- Dois recibos `repository_process_start` seguem `uncertain` e aguardam reconciliação pelo Owner: `command_fc74627a-d636-4524-8b0c-5a0e46fd4d3e` (23/11/2026) e `command_499518c0-afae-41ab-a4f4-ce0a573bbb29` (06/12/2026). Nenhum dos dois foi repetido.
- HMR real, interação autônoma mais ampla, captura visual e estabilidade prolongada não homologadas.
- Pages: API e UI implementadas; ver contrato e gates específicos.
- Distribuição comercial e cutover global não certificados; ver [Cutover](CUTOVER.md).
- Histórico de estados anteriores: ver Git (`git log -- docs/ARCHITECTURE.md`). Esta seção traz só o estado vigente, sem diário cronológico.

## 9. SSOT documental

Arquitetura global neste documento; Canvas e Pages definem seus próprios contratos. README/AGENTS são roteadores. CUTOVER trata migração/distribuição; evidências registram testes e checkpoints. Atualizar seção vigente junto ao código, sem acrescentar instruções cronológicas contraditórias. Revisões anteriores recuperáveis via Git. Não remover código ainda consumido sem migração/testes. Nenhum commit local implica push, merge ou publicação.

A edição possui um mapa de navegação opcional em editions/<id>/workspace.json, validado pelo ForgeEditionWorkspaceGuide. Ele contém exclusivamente títulos, descrições de navegação e caminhos de arquivos/diretórios da fonte verdadeira do projeto — nenhum status de lifecycle, grant, token, execução ou release. O único Host/Store/MCP permanece inalterado, e o OrdaX não recebe um frontend paralelo.

A matriz de homologação do Forge MCP em FORGE-MCP-HOMOLOGATION.md registra catálogo, projeções e evidências por ferramenta; ela acompanha o estado sem alterar as regras de autoridade daqui.

## 10. Apresentação segura de Markdown

Pages e relatos do Workbench usam o módulo compartilhado `forge-markdown-view.mjs`. Ele apresenta headings, parágrafos, listas, citações, tabelas, links HTTP(S), código cercado e separadores sem interpretar HTML salvo como markup executável. URLs inseguras e sintaxe de imagem permanecem texto; a prévia não carrega imagens remotas. A Page mantém o Markdown original no editor e oculta da prévia o heading que repete seu título. Alterações futuras devem preservar essa fronteira e cobrir renderização, links e blocos com testes.
