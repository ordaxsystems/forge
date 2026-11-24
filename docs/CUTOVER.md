# Corte do Forge — estado e gates

**Escopo atualizado em 23/11/2026:** Forge também será nossa implementação de Spaces + Pages. A evolução é incremental no Core/MCP único, sem alterar os gates de cutover nem declarar instalações concluídas. Consultar [roadmap Spaces + Pages](SPACES-PAGES-ROADMAP.md) para S0–S4, estados e aceitação. O projeto dedicado Achegue-se continua único nesta edição até haver homologação de multi-Space.

**Origem:** `ordaxsystems/ordax-apps/main` em `405c2dce3f08449169553edcb2aed16152386fc9` (snapshot inicial; deve-se reconferir `main` antes do corte).

**Destino:** `ordaxsystems/forge`.

## Inventário inicial comprovado

- Extração Git filtrada apenas a `forge/` e `forge-git/`, com **326 commits** históricos relevantes.
- Código reorganizado em `apps/forge/` e `apps/forge-git/`, mantendo o vínculo de paths relativos entre ambos.
- Duas edições declaradas em `editions/`, compartilhando o identificador da implementação MCP e com perfis/SQLite diferentes.
- Testes novos de configuração de edição: **4/4 verdes**.
- Baseline legado **antes** da mudança de diretórios: `forge` 27/28; `forge-git` 69/75. Foram reconciliados contratos desatualizados: quatro testes esperavam a antiga rota `/owner-dispatch`, já ausente do MCP, e foram substituídos por teste negativo de ausência da rota, ausência de envio GPT e ausência de novo Run. Outras expectativas de escopo e consentimento foram alinhadas ao código realmente presente.
- **Validação local após reconciliação:** `npm run validate` -> 4/4 testes de edição, 28/28 Forge e 72/72 Forge Git, total **104/104** verdes. Isso não equivale à prova E2E das instalações.

## Gates, em ordem

1. **Extração e histórico** — validar árvore, ausência de código de outros apps, origem e SHA no novo repo.
2. **Testes e dependências** — testes locais `npm run validate` aprovados; confirmar CI no novo remoto e não reintroduzir testes de despacho legado. Ainda falta prova de build/install e E2E.
3. **MCP universal** — separar os contratos genéricos dos adaptadores específicos, sem duplicar entrypoints, serviços, tarefas, memórias ou banco.
4. **Isolamento real** — conferir execução, instalação, grants e perfil SQLite de cada edição; o manifest de edição não basta.
5. **Prova E2E de duas edições** — um chat/projeto por edição, execução com recibos e conciliação, reinício, concorrência, leitura de estado no App e ausência de vazamento entre edições.
6. **Repontar consumidores e docs** — atualizar builds, instaladores, links, workflow e ownership do `ordax-os`, `ordax-apps` e Forge Git conforme owners. O SSOT de documentação operacional precisa apontar para o novo repositório.
7. **Corte definitivo** — confirmar HEAD de origem novamente, importar qualquer delta legítimo, parar writers antigos, publicar artefato canônico, só então remover `forge/` e `forge-git/` do `ordax-apps` e eliminar referências funcionais. Não manter clone, fallback ou dual owner.

## Dívida a resolver antes de remover legado

`apps/forge/source-lock.json` e `apps/forge/product/OWNED-SOURCE.json` ainda têm consumidores reais em scripts de bootstrap, verificação e testes. Não são uma autorização de atualização/sincronização com `ordax-flow`; precisam ser substituídos por proveniência/candidatos canônicos do próprio Forge e, depois, removidos da fonte executável. Não deletar cegamente e quebrar o instalador.

**Estado atual deste documento:** estruturação em andamento, não homologado e sem cutover da instalação existente.

## Atualizacao de implementacao — edicoes multi-projeto

- Ativacao de projetos dedicados agora usa o mesmo `forge-dedicated-project.mjs`, com manifesto de edicao validado para OrdaX ou Achegue-se e sem segundo banco/servico MCP.
- No Host, `--forge-edition=ordax|acheguese` escolhe explicitamente um perfil local de desenvolvimento isolado. Sem o argumento, o Host conserva seu comportamento anterior. O Owner Core existente nao aceita a selecao de edicao ate termos grants/cutover reais.
- Cada edicao armazena o projeto dedicado e dados no proprio SQLite, com nome separado. Um objeto de configuracao nao concede autorizacao de terminal, arquivos, repo ou dispositivo.
- `forge-dedicated-project` le o esquema OrdaX existente e o esquema de edicoes novo, sem regravar dados antigos. Isso e uma compatibilidade de **dados** necessaria ao corte fisico, nao fonte de codigo duplicada.
- Edicoes nao OrdaX recusam operacoes `ordax_*` diretamente e no catalogo MCP. O Node Host experimental nao publica canal remoto nem abre ports nativos.
- Verificacao integrada: dois nucleos simultaneos com bancos separados, Task e recibo idempotente, isolamento de projetos, rejeicao de escopo e retomada apos reinicio. O arquivo `apps/forge/product/test/forge-edition-runtime.test.mjs` integra esses cenarios ao gate da raiz.
- Para distribuicao Windows, o modulo de validacao foi movido para dentro de `apps/forge/product/src` (incluso no closure do Electron); os workspaces apenas reexportam sua API. Evita import runtime que saia do pacote ASAR.

**Nao afirmar cutover**: nao ha MCP Achegue-se conectado ao ChatGPT nem adaptadores Git/terminal autorizados, empacotamento das duas edicoes ou prova fisica de update da instalacao existente. O codigo antigo permanece na origem enquanto estes gates estiverem pendentes.

### Smoke fisico do Node Host — Achegue-se

Em Windows, no DESKTOP-4UFL03B, a edicao Achegue-se foi inicializada pelo host supervisionado com `node product/scripts/start-host.mjs --forge-edition=acheguese`. No listener loopback `127.0.0.1`, a sessao HTTP retornou 200; a consulta autenticada ao Core listou exatamente um projeto, `Achegue-se`, e `49` ferramentas expostas na projecao de status, sem entradas `ordax_devices/native/repository/execution`. O gateway MCP remoto permaneceu **desativado**; nenhuma execucao GPT foi solicitada. O processo supervisionado do smoke foi encerrado. Isto comprova startup/consulta local, nao acesso remoto ao ChatGPT nem autorizacao de efeitos no projeto.

O runner Windows do primeiro CI ampliado exibiu duas falhas nas fixtures antigas do catalogo OrdaX, embora os testes de edicoes e os jobs Forge App/Git tenham passado. As fixtures agora usam um diretorio temporario canonizado antes de montar o checkout de teste, preservando as verificacoes de raiz real/remote correto em vez de relaxar a validacao da aplicacao.

O run de reconciliacao `45096763903` da `main` passou nos tres jobs (edition-contract, Forge App e Forge Git); 115 testes do gate local passaram. Os Actions foram atualizados para as versoes v7 com runtime Node24 declarado, evitando os warnings de Node20 dos v4.

## Gate de universalizacao GitHub — implementado, remoto pendente

- Forge MCP: contratos repository_* e work_repositories_set agora suportam repositorios GitHub com verificacao exata da origem, sem afrouxar o claim da Task, Owner grant ou a verificacao do HEAD.
- Portas de Git/arquivo/processo: uma implementacao compartilhada serve OrdaX e Achegue-se; operacoes ordax_* conservam contratos e catalogo OrdaX especificos.
- Composicao de edicao: Node Host sem Owner grant possui um catalogo informativo que permanece indisponivel ate checkout Git fisico verificado. Um manifest nao concede permissao.
- Prova: fixture local com origem washingtonmsdj/acheguese, chamada Forge MCP JSON-RPC real dentro do processo de teste, leitura sob Owner grant simulado e recusa de escrita sem grant. Nao houve clone autenticado nem alteracao do codigo do Achegue-se.
- Bloqueio externo observado: a conexao real do Forge MCP ao aplicativo existente informou online=false para a instancia OrdaX Forge 0.2.0-alpha.42. Nao existe prova de registro remoto da edicao Achegue-se. Nao declarar uso remoto por ChatGPT como concluido.
- Proximo gate: integrar selecao de raiz no Owner UI e a sessao OAuth/capabilities reais por edicao, publicar no gateway Forge atual e realizar E2E pelo conector. Depois, empacotar e fazer cutover do ordax-apps.

## Owner remoto por edição — contrato implementado

- Entrada Node Host Windows com Owner explícito: node product/scripts/start-host.mjs --forge-owner-core --forge-owner-core-approved --forge-edition=acheguese --forge-edition-mcp-approve (executado em apps/forge). O consentimento da edição não é automático: o último argumento, fornecido por quem controla o computador, autoriza exclusivamente a capacidade SQLite/MCP daquela edição.
- O Host lê apenas a sessão OAuth já selada em LOCALAPPDATA/OrdaX/Forge; não copia bearer nem refresh token. A instância Achegue-se mantém estado próprio em LOCALAPPDATA/OrdaX/Forge/editions/acheguese-forge/data e publica nome Forge Achegue-se no gateway Forge existente.
- Aplicação instalada OrdaX: não migra dados e continua na raiz original. A edição sem grant native não compõe file broker, terminal ou Git autorizado; não há privilégio herdado entre bancos/edições.
- O gateway usa o mesmo protocolo e o mesmo MCP e produz instance_id persistente por edição. O Owner trust é registrado somente no banco daquela edição e não revoga nem reusa o app approval do OrdaX.
- Teste de regressão: forge-edition-remote-owner.test.mjs verifica dois registros isolados, negativa sem consentimento, distinção do catálogo OrdaX e a execução de uma Task via envelope JSON-RPC do Forge MCP com gateway simulado.
- A prova real exige que o gateway aceite a sessão OAuth existente, a instância registre presença e que a conexão do ChatGPT seja selecionada/atestada. Registro na rede não equivale automaticamente a conexão selecionada no ChatGPT.

## Diagnóstico de saúde do gateway por edição

O Host expõe a saúde do MCP como projeção read-only da operação existente orchestratorInvoke(status), sem outro canal ou endpoint de comando. O objeto remoteGateway inclui configured/running/connected, instanceId, catalogDigest, catalogSynchronized, accountConnected, lastSeenAt, workers, activeRequestCount e lastErrorCode sanitizado, sem bearer, refresh token, caminho de perfil ou detalhes de grant.

Prova física da rodada atual: no DESKTOP-4UFL03B, o processo Node Owner da edição Achegue-se iniciou com a sessão OAuth existente. O Host respondeu 200 em /api/session, listou só o projeto Achegue-se e informou catalogo indisponivel (forge_edition_repository_root_not_selected). O Forge MCP deste ChatGPT ainda estava selecionado na instância antiga OrdaX Forge, offline; a seleção da nova instância no conector permanece um gate separado. O novo processo é supervisionado pelo OrdaX MCP; não alterar os escritores da instalação OrdaX nesta fase.
### Resultado do teste físico remoto, com retomada

Evidence SSOT: docs/evidence/forge-acheguese-remote-gateway-20261123.json. O Node Owner da edição Achegue-se concluiu registro real no gateway remoto existente. No restart controlado, sem repetir a flag de aprovação, a mesma identidade de instância e o consentimento persistiram; PRAGMA quick_check retornou ok. O diagnóstico do Host mostrou gateway configurado, em execução, conectado, catálogo sincronizado, OAuth conectado, zero requisições ativas e nenhum erro. A origem e o app do OrdaX não foram alterados. O conector deste ChatGPT permaneceu selecionado na instância antiga OrdaX Forge offline; até trocar a seleção, não alegar execução remota autenticada por esta conversa nem liberar Git/processos do Achegue-se.
## Gate de leitura física para Forge Achegue-se

O repositório real washingtonmsdj/acheguese foi clonado para a pasta GitHub do computador autorizado, em um checkout distinto do Forge, na revisão 0725851470cc28c65024456227ea12e02ff33765. O clone foi criado limpo e teve a HEAD comparada com a main remota. Isso é evidência de checkout; não autoriza o MCP, por si só, a ler ou alterar o repositório.

O único Node Owner Forge pode receber --forge-edition=acheguese, --forge-edition-repository-root=<diretório-físico-absoluto> e, somente na primeira vinculação de leitura, --forge-edition-repository-read-approve. Os parâmetros --forge-owner-core e --forge-owner-core-approved continuam obrigatórios; nenhum parâmetro pode ser fornecido pelo browser ou por ferramenta MCP. O Core valida Git origin, raiz física e identidade de Owner autenticada usando ForgeLocalRepositoryOwnerBindings, a mesma implementação compartilhada com OrdaX. Apenas ForgeRepositoryOwnerReadPort é vinculada: escrita, processo e grant de outros projetos NÃO são criados.

O primeiro registro no gateway Forge MCP não anuncia novos recursos. Depois de o gateway vincular a identidade OAuth validada do Owner, o Core revalida seleção física e aprovação e republica o catálogo de ferramentas de leitura pelo fluxo de presença já existente. A retomada preserva aprovação de leitura sem exigir outra autorização, mas revalida origem e identidade física. Raiz alterada, Owner diferente ou origem não canônica levam a falha fechada. O mecanismo não fornece write/process sem contratos e autorizações próprios.

O teste apps/forge/product/test/forge-edition-owner-read.test.mjs comprova seleção e aprovação explícitas, catálogo inicial sem read, publicação subsequente com read (sem write/process), leitura real de fixture Git vinculada a Task e claim, retomada com a mesma identidade e recusa de alteração da origin. Esse teste integra o gate validate:editions. A prova física com checkout real e seleção do gateway no ChatGPT deve ser registrada após execução.
## Prova física do checkout Achegue-se, leitura e retomada

A evidência canônica está em docs/evidence/forge-acheguese-physical-repository-read-20261123.json. Foi clonado o checkout real washingtonmsdj/acheguese (0725851470cc28c65024456227ea12e02ff33765) no computador autorizado. A origem Git foi verificada pelo Forge Node Owner e o Host publicado confirmou catálogo disponível para exatamente esse repositório. A porta de leitura ficou ativa e o gateway existente retornou running/connected/catalogSynchronized=true. Os acessos WRITE/PROCESS ficaram false.

A primeira vinculação ocorreu por execução Owner explicitamente aprovada. Em seguida o processo supervisionado foi encerrado graciosamente com exit=0, e reiniciado SEM a flag de aprovação de leitura. O mesmo banco/perfil, o mesmo instance_id e o grant READ persistiram; o Forge repetiu a checagem física e restaurou exclusivamente a porta de leitura. Checkout e main remota continuaram idênticos e limpos. Não houve modificação de arquivos do projeto nem da instalação OrdaX.

Gate local: 125/125 testes, 0 falhas. CI da main aprovado em https://github.com/ordaxsystems/forge/actions/runs/45104773220. A conversa atual ainda está vinculada à instância anterior do conector, portanto a execução remota por ESTE ChatGPT não está atestada. Para concluir o corte definitivo falta validar essa seleção no conector, grants WRITE/PROCESS independentes, empacotamento e eliminação da fonte Forge em ordax-apps.
## Apresentação de desktop DEV da edição Achegue-se

O Host Node e o Forge MCP podem estar conectados sem criar uma janela. Para evitar confundir serviço com aplicativo, a apresentação da edição passa a reutilizar os recursos canônicos desktop/ui.html, ui.js, product-brand.mjs e host-browser-server.mjs. O nome exibido vem do label validado em editions/acheguese/edition.json, não de cópia do frontend. A edição OrdaX conserva sua identidade de produto.

Launcher canônico DEV Windows: apps/forge/product/scripts/open-edition-ui.ps1. Ele descobre uma única porta loopback pertencente ao processo Node Owner da edição, autentica sessão local e verifica o projeto Achegue-se antes de abrir uma janela Chrome em modo app com perfil de visualização isolado. Se o Host não estiver ativo, pode iniciar o mesmo Core Node com os flags Owner já aprovados, sem repetir o consentimento MCP nem o READ grant. Nunca deve criar uma segunda instância Core quando uma já estiver validada. O atalho do Windows aponta para este script versionado, não para porta efêmera.

O visualizador Electron do produto foi identificado no código, porém a tentativa de abertura pelo executável OrdaX Forge 0.2.0-alpha.42 instalado não produziu janela visível. O processo de teste, sem janela e sem Core próprio, foi encerrado. A janela do Chrome em modo app é APENAS o cliente de apresentação DEV do Host existente; não alegar que foi publicado o instalador Electron independente Forge Achegue-se. A futura entrega assinada deve reutilizar o cliente visual-only existente e compartilhar Core/MCP, sem duplicar Store.
## Adaptação de produto: UI da edição Achegue-se

A interface do painel dedicado agora resolve breadcrumb, nome, repositórios e rótulos pelo projectScope da mesma base SQLite. O catálogo de um repositório do Achegue-se não é tratado como catálogo multi-repo OrdaX, e a chamada ordax_devices deixa de ser feita nesta edição. O dashboard ganha Mapa do projeto (cinco áreas) e links GitHub para caminhos de fontes reais, fixados ao SHA quando o checkout foi realmente verificado. O mapa não anuncia módulos como ativos sem consultar o lifecycle original, não faz prefetch de arquivos nem fornece grants.

A operação MCP project_context agora oferece exatamente os mesmos apontadores ao GPT, para facilitar a retomada entre conversas, sem ler os arquivos automaticamente, inferir estados nem criar grants. A UI de Achegue-se usa identidade petróleo/solar do produto sem importar seu frontend React para dentro do Forge. A variante OrdaX permanece com seu layout e integrações exclusivos, compartilhando o mesmo renderer, Store, Task, MCP, HTML e CSS. Os testes garantem isolamento das duas edições, rejeição de caminhos perigosos e links que exigem origem exata.

Próxima comprovação física: reiniciar apenas o Host da edição Achegue-se, verificar a guia no navegador real, manter o catálogo MCP sincronizado e documentar somente o que o runtime atestou. Execução de tarefas do Achegue-se exige Task/claim/recibos e autorização física independente para escrita/processos; o browser continua um observador.
## Prova do painel adaptado do Achegue-se no desktop

Estado certificado nesta rodada: fonte em docs/evidence/forge-acheguese-desktop-live-20261123.json, depois dos commits be5d90bd (painel, fontes e MCP) e b0d11b33 (título da janela). O Node Owner do Achegue-se foi reiniciado sem repetir aprovação de leitura, e o Host respondeu 200 com title="Forge Achegue-se", projeto Achegue-se único, guide de 5 seções/15 fontes, project_context MCP com o mesmo guia, gateway remoto connected/catalogSynchronized=true, leitura Git verdadeira, escrita/processos falsos. A janela do desktop foi reaberta pelo mesmo atalho DEV e identificada visualmente pelo gerenciador de janelas. O checkout washingtonmsdj/acheguese continuou limpo e alinhado à main SHA 0725851470cc28c65024456227ea12e02ff33765; nenhuma mudança ao aplicativo público foi feita. Os jobs CI foram aprovados para b0d11b33 em https://github.com/ordaxsystems/forge/actions/runs/45110599734.

O conector Forge desta conversa ainda está preso à antiga instância OrdaX Forge offline; a instância Achegue-se está ativa no gateway mas não selecionada neste chat. Não afirmar que houve uma invocação remota por esta conversa, nem que há instalador Electron nativo já homologado. Próximo corte do produto: selecionar a instância Achegue-se no conector, registrar trabalho com Task/claim e atestar reais ferramentas pelo MCP. Segurança do Achegue-se segue bloqueada pelas issues 305, 660, 649 e pelo Security Scan falho de 16/11; não contornar gates de RLS, PostgREST ou migrações para declarar o MVP pronto.
## Estado real do gateway e seleção ChatGPT na edição Achegue-se

No dashboard de Achegue-se, a área Memória e evidências reaproveita somente a resposta existente do Host status, sem endpoint, timer ou banco adicional. Ela distingue três fatos: presença e sincronização do gateway do Host; seleção do cliente ChatGPT (não atestável pelo Host, pois o vínculo conta+cliente vive na Platform); permissões físicas separadas de leitura, escrita e processos. Mesmo gateway conectado e catálogo sincronizado NÃO autorizam o App a declarar que este chat selecionou a instância Achegue-se. O usuário deve consultar as operações de lista e seleção no conector autenticado; sem elas, não há migração automática e não se muda o vínculo de outro cliente por SQL privilegiado.

A apresentação é read-only e restringe o detalhe a editionId=acheguese; Forge OrdaX e fluxos não dedicados usam o mesmo renderer sem receber dados inventados. A validação cobre ausência de gateway, presença sem sincronização, instância verificada, binding não verificável e grants READ/WRITE/PROCESS independentes.

## Checkpoint de seleção nativa Achegue-se e vínculo ChatGPT

Prova datada de 23/11/2026 em docs/evidence/forge-acheguese-instance-selection-20261123.json, publicada junto com este documento na main. A Platform integrou PRs #444 e #446: migração única aplicada no Supabase canônico (ledger 20261123052843) e Worker implantado no workflow https://github.com/ordaxsystems/ordax-platform/actions/runs/45118337573. A API de seleção foi validada por HTTPS HTTP 200, com duas instâncias no escopo OAuth.

O cliente OAuth **nativo do Forge App**, armazenado com credenciais seladas, chamou forge_instances_list, forge_instance_select e readback forge_connection_status para escolher explicitamente Forge Achegue-se na instância 5441123d-00f8-4707-b67d-6720f0e2ebf7, online. Descobriu um projeto, um coordenador e 43 ferramentas MCP. Isso NÃO seleciona a instância para outro cliente OAuth.

A conversa ChatGPT corrente permanece vinculada à instância OrdaX Forge 97f640fc-8254-4e5b-adb6-d266f59843d1, offline, com catálogo antigo sem forge_instances_list ou forge_instance_select. A implementação no Worker já existe; falta atualizar/reconectar o catálogo do conector ChatGPT e escolher explicitamente a instância nele. Não alterar vínculo de outro cliente por SQL privilegiado nem redirecionar silenciosamente.

A tentativa de criar a primeira Task pelo cliente nativo retornou forge_mcp_retry_correlation_required, conforme o contrato de sessão GPT verificada. Sem falsificar a proveniência de openai/session ou contornar a proteção, a operação foi interrompida; a leitura posterior confirmou **zero Tasks e zero memórias** criadas. O repositório físico Achegue-se permaneceu inalterado; somente READ está autorizado, WRITE/PROCESS indisponíveis. O Host e a janela DEV do Forge Achegue-se estão ativos, sem afirmar um instalador Electron independente.

Próximo ciclo: atualizar o catálogo do conector ChatGPT, selecionar Forge Achegue-se por ferramenta oficial com expected_instance_id, descobrir o projeto e criar/retomar Task com correlação autêntica, claim e recibos. Se o trabalho exigir escrita/processos, evoluir e testar o mesmo Forge App/MCP sob grants separados antes de modificar o projeto. A fonte única das regras de continuidade permanece editions/acheguese/workspace.json.


## Forge Achegue-se: autorização física independente de escrita e processos

O mesmo Forge Core, Store SQLite, Host e gateway MCP publica ferramentas READ/WRITE/PROCESS para a edição Achegue-se. A fonte de verdade de projeto, Tasks, claims, recibos, identidade Git e consentimentos não muda. O host genérico e o browser são somente leitura e não podem usar os parâmetros de Owner. O domínio externo do Achegue-se NÃO ganha acesso apenas porque o Host está online ou porque o OAuth está autenticado.

Entrada canônica no Windows DEV: executar o Node Host no mesmo perfil Owner com as opções existentes --forge-owner-core, --forge-owner-core-approved, --forge-edition=acheguese e --forge-edition-repository-root=<pasta-absoluta-do-checkout>. A aprovação inicial de leitura é --forge-edition-repository-read-approve. Os dois consentimentos seguintes são independentes: --forge-edition-repository-write-approve e --forge-edition-repository-process-approve. Cada um requer o READ já aprovado e a identidade física de Git/origin ainda válida; não se deduz acesso da sessão OAuth. O Core atualiza os mesmos consentimentos de SQLite somente depois de vincular identidade Owner efetiva ao gateway.

Para revogar separadamente em reinicialização autorizada do mesmo Host: --forge-edition-repository-write-revoke e --forge-edition-repository-process-revoke. Aprovar e revogar o mesmo acesso em um lançamento, duplicar flags, omitir a pasta, mudar de edição ou usar o Host sem Owner são recusados. As ferramentas removidas desaparecem do catálogo remoto republicado, sem tocar no acesso de leitura ou no outro consentimento. Toda operação continua exigindo Task, claim válido, repositório atribuído, recibo de comando e revalidação da origem Git por efeito.

A execução de processos usa o executor existente com argv sem shell, escopo de diretório, limite de simultaneidade e timeout, stdout limitado e status não atestado até confirmação. Não há serviço próprio para a edição nem novo banco. O App expõe o estado de autorização separadamente do vínculo ChatGPT, que precisa ser selecionado por seu cliente OAuth. Permissões não são alteradas em função de um mapa de arquitetura ou um comando do GPT.


## Prova física Forge Achegue-se: READ + WRITE + PROCESS

Evidência versionada: docs/evidence/forge-acheguese-owner-dev-ports-physical-20261123.json. O commit 4d88c9df da Forge main foi homologado pelos três checks do CI https://github.com/ordaxsystems/forge/actions/runs/45123281181 e por 132 testes locais sem falhas. No DESKTOP-4UFL03B o Host Owner foi reiniciado com aprovação de WRITE e PROCESS separadas, conservando READ no mesmo SQLite da edição. O gateway permaneceu na instância 5441123d-00f8-4707-b67d-6720f0e2ebf7, connected=true e catalogSynchronized=true. O banco canônico da Platform publicou 45 ferramentas, incluindo leitura Git, escrita física e processos; ferramentas OrdaX de dispositivos não foram herdadas.

O atalho DEV abriu a janela Forge Achegue-se na nova porta local do Host, substituindo somente a janela antiga dessa edição e sem fechar o Chrome geral. O repositório washingtonmsdj/acheguese permanece sem mudanças, em main SHA 0725851470cc28c65024456227ea12e02ff33765. O projeto Forge Achegue-se mantém zero Tasks e zero ações remotas em execução. Não confundir portas físicas aprovadas com trabalho executado no produto: toda mutação exige Task/claim, escopo Git e recibos verificados. Este ChatGPT está vinculado à instância correta, mas a sessão corrente ainda apresenta apenas quatro meta-tools do conector; as ferramentas do catálogo dinâmico precisam ser carregadas antes de prosseguir com o desenvolvimento por meio do Forge MCP.
