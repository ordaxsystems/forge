# Arquitetura canônica do Forge — evolução multi-edição

**Atualização de produto 23/11/2026:** o Forge é nossa alternativa própria ao ChatGPT Spaces, com execução observável por GPT/Forge MCP. **Space lógico corresponde ao projeto já existente**; Pages persistem no SQLite canônico, sem segundo banco/autoridade. Esta camada é descrita em [Forge Spaces + Pages — roadmap](SPACES-PAGES-ROADMAP.md). As edições dedicadas permanecem restritas aos seus projetos autorizados; API de Pages em código não significa UI nem instalação homologadas.

## Autoridade de produto

O Forge é um **produto independente** com uma fonte Git. Edições são configurações isoladas do mesmo núcleo, não forks permanentes. O projeto administrado pelo Forge não é proprietário do Forge. Código do Achegue-se e do OrdaX permanece nos seus respectivos repositórios.

```text
GPT Chat A / GPT Chat B / demais clientes autorizados
                  |
            Forge MCP único
    (ferramentas + claims + recibos)
                  |
     Core / armazenamento transacional
            + leituras/eventos
                  |
         Forge App / Forge Git
       (visualizadores, sem executor)
                  |
        seleção explícita de edição
      /                          \
 Forge OrdaX                Forge Achegue-se
 projeto, dados, grants     projeto, dados, grants
 e workspace isolados      e workspace isolados
```

`packages/edition-config` é a autoridade declarativa de edição. `editions/*/edition.json` identifica destino e namespace local. Estes arquivos **não criam** sessões, não concedem ferramentas e não comprovam que a edição esteja pronta.

## Fronteiras que não devem ser violadas

- **Forge MCP:** único catálogo genérico de ferramentas de arquivos, Git, terminal, processos, gestão de Tasks, memória e recibos; execução apenas por capacidades reais e escopo autorizado.
- **Forge App/Core:** banco local/SQLite, CAS e transações, renderização e projeção; migrar os caminhos históricos que executam trabalho para o MCP, com E2E.
- **Forge Git:** cliente de transporte/leitura/visualização, jamais outro planejador, executor ou ledger.
- **Edição:** nome, projeto, localização de dados, adaptadores aplicáveis; estado sempre segregado.
- **Adaptadores:** lógica específica de OrdaX ou Achegue-se fora do núcleo genérico; interfaces explícitas e testáveis.
- **Outros repositórios:** `ordax-os`, `ordax-runtime`, `ordax-platform` e `acheguese` continuam owners independentes.

## Evidência e memória

O GPT mantém pelo Forge MCP todo estado operacional relevante: Tasks, dependências, planejamento, progresso, Pages, documentação, decisões, memória, evidências e handoff. Atualiza registros estáveis após mudanças relevantes e antes da liberação da Task; não transfere manutenção rotineira ao usuário. O App apresenta e persiste os dados, sem iniciar trabalho autônomo. O painel Estado do trabalho deriva escopo, reserva, checkpoint, rascunhos e evidências das projeções já carregadas pelo editor; apresenta objetivo, DAG de Tasks, dependências e aceitação canônica usando a leitura work_plan já realizada pelo orquestrador, sem nova consulta ou novo armazenamento; não infere porcentagens, execução do GPT nem atribui recibos históricos do projeto a uma Task sem prova. O histórico apresenta a projeção project_activity existente; os eventos do Core acionam atualização coalescida de Tasks, memória, evidências e Pages visíveis, preservando rascunhos humanos. O plano distingue candidatos do DAG de Runs de claimCandidates: a admissão reutiliza a política de claim, exclui reservas e efeitos pendentes, sem transformar claim em Run ou aceitação. Handoff conserva recibos históricos e distingue um efeito bloqueante de uma falha pré-spawn comprovada que não bloqueia nova reserva; nunca permite replay. A aceitação MCP-first de um marco exclusivo de validação exige contrato imutável declarado em work_create (repositório, HEAD, digest do comando), recibo nativo de processo exato concluído com código zero, checkout limpo antes e no aceite, grants vigentes e claim legítimo. work_accept usa o ledger existente e não fabrica Run; não certifica implementação, integração Git nem publicação. Tasks gerais existentes não podem ser reclassificadas para encerrar artificialmente. O mesmo work_accept suporta marcos delimitados de implementação local declarados na criação por integrationBaseSha, integrationPaths, validationRepository e validationArgv: exige recibos de escrita da Task no checkout/base exatos, ancestralidade Git, main local limpa, conjunto exato de paths alterados, blobs Git idênticos ao readback e processo de teste declarado concluído. Até 64 paths por marco, com leitura em lote no mesmo Owner/broker e recibos individuais. Se integrationRequireRemoteMain=true foi declarado antes do trabalho, o mesmo aceite exige leitura viva de origin refs/heads/main via Git e grants READ/PROCESS, HEAD exato, escopo revalidado e observação persistida; ref local origin/main não serve. A observação é histórica, não prova quem publicou, HEAD atual, deploy, qualidade semântica ou publicação de deploy. Entregas multi-repositório usam Tasks por owner/repositório e dependências no DAG existente, sem aceite global artificial. A orientação executável vigente está em forge-executor-context.mjs; autorização e recibos permanecem independentes.

Um checkpoint, handoff ou memória não é verdade definitiva. Antes de retomar, confrontar com Git, filesystem, processo, PR e recibos atuais. Claims expirados não autorizam repetir efeito incerto. Nenhum chat é identificado por aba, URL ou rótulo não atestado.

## Migração física

Hoje os módulos de MCP/execução ainda residem em `apps/forge/product/src`, incluindo arquivos específicos de OrdaX, e o Forge App possui rotas históricas de execução. A nova configuração de edições é real e testada, mas **não** significa que o Forge Achegue-se já executa tarefas nem que o MCP está universalizado. O corte exige extrair contratos genéricos sem copiar implementações e adaptar os consumidores existentes com testes E2E.

Leia `docs/CUTOVER.md` para a sequência executável e gates.

## Composicao das edicoes no runtime

O manifesto versionado traz `id`, `primaryRepository`, `profile`, `mcp` e metadados do projeto dedicado. A regra e sempre escolher a edicao explicitamente. O parser pertence ao produto `apps/forge/product/src/forge-edition-config.mjs`, para existir tambem dentro do pacote Electron. `packages/edition-config` nao duplica implementacao.

`activateDedicatedForgeProject(service, edition)` utiliza o mesmo SQLite Store, `lab_projects`, `tasks`, `lab_command_receipts` e mecanismos de transacao/claims da edicao OrdaX. O escopo e persistido por perfil; a leitura falha se o projeto real nao coincidir. Nenhuma opcao de edicao cria um grant.

O Node Host de desenvolvimento so seleciona edicao fora do Owner Core, com `--forge-edition=<id>` e perfil separado. A edicao Achegue-se utiliza o mesmo codigo de App/Core mas permanece sem acesso a filesystem/Git/terminal/Runtime ate o MCP oferecer ports nativos e autorizacao proprios. Operacoes `ordax_*` sao rejeitadas fora da edicao OrdaX. O caminho atual e uma etapa implementada de isolamento e nao o estado final do MCP universal.

## MCP universal: GitHub repository identity (2026-11-22)

As operacoes genericas repository_* e work_repositories_set aceitam agora identidades canonicas de repositorios GitHub, sem o prefixo OrdaX. O modulo unico forge-github-repository-identity.mjs valida identidade e origem Git. Os mesmos ForgeLocalRepositoryOwnerBindings, ForgeRepositoryOwnerReadPort e ForgeRepositoryOwnerProcessPort continuam donos de vinculo fisico, autorizacao por projeto/Task, atestacao, CAS e recibos. Nao foi introduzido um segundo MCP, executor ou banco de claims.

O catalogo forge-edition-repository-catalog.mjs e o adaptador neutro da edicao. Um checkout deve ser selecionado pelo Owner de maneira explicita. O catalogo revalida raiz canonica, origem Git e HEAD; antes dessa verificacao declara indisponibilidade. Mesmo com checkedOrigin=true, read/write/process permanecem sem grant ate os gates de identidade e consentimento reais. A composicao do Node Host usa este catalogo sem conceder poderes ao browser. As operacoes ordax_* continuam especificas do OrdaX e nao aparecem no catalogo Achegue-se.

O teste forge-generic-repository.test.mjs exercita um Git temporario com origem Achegue-se, reivindicacao de Task, associacao de repositorio, autorizacao simulada do Owner com as classes reais e chamada JSON-RPC MCP de leitura. Ele tambem cobre rejeicao de origem adulterada, ausencia de grants e catalogo especifico do OrdaX. Nao confundir este fixture com acesso real ao repositorio privado do usuario.

## Node Owner remoto e identidade compartilhada

A autenticação do computador é uma identidade de conta única lida do perfil Windows protegido com DPAPI. Um Forge por projeto usa uma instância separada no mesmo Forge Remote Gateway e uma base SQLite distinta. O arquivo de sessão OAuth não é copiado; ele é consultado no perfil de origem autorizado. O consentimento da instância edição é local, separado e depende do comando Owner explícito. Ferramentas SQLite trabalham com Task/claim/projeto da própria edição. Operações de arquivos, Git e processos permanecem indisponíveis até as portas físicas e grants específicos serem ligados por um Owner verificado. Nunca transformar autenticação em permissão.

## Um único Owner para leitura de repositórios por edição

As edições OrdaX e Achegue-se chamam ForgeLocalRepositoryOwnerBindings e ForgeRepositoryOwnerReadPort do mesmo produto. Um parâmetro explícito no processo Node Owner seleciona a raiz física; aprovação independente habilita exclusivamente READ. Somente depois do registro no Forge Gateway autenticar o subject OAuth o catálogo remoto é atualizado para anunciar leitura. O Core verifica a origem Git a cada operação, a Task associada, o claim e a identidade da raiz; nenhum nome de edição, configuração ou sessão de conta equivale a concessão de acesso. Revogar ou invalidar a raiz deve tornar as leituras indisponíveis sem ampliar permissões. Um Host passivo e uma edição sem aprovação não criam portas nativas.
## Guias de trabalho por edição — navegação, não SSOT de produto

A edição possui um mapa de navegação opcional em editions/<id>/workspace.json, validado pelo ForgeEditionWorkspaceGuide. Ele contém exclusivamente títulos, descrições de navegação e caminhos de arquivos/diretórios da fonte verdadeira do projeto — nenhum status de lifecycle, grant, token, execução ou release. O único Host/Store/MCP permanece inalterado, e o OrdaX não recebe um frontend paralelo.

Em Achegue-se, os apontadores mostram as autoridades src/app/config/productModuleRegistry.ts, platformCapabilityRegistry.ts e lifecycleRegistry.ts; app/routes, modules/business, core, shared e integrations; docs/SCREEN-MAP.md, docs/FEATURE-MAP.md, docs/08-roadmap/EXECUCAO_MAIN_ONLY.md, SECURITY.md e package.json. Os estados ativos/pausados são sempre consultados no repositório Achegue-se, nunca duplicados em Forge. O mapa é mostrado na visão geral e na aba Arquitetura.

O Host injeta o mapa na projeção read-only projects_list para a UI e no retorno autenticado da operação MCP já existente project_context, sempre quando o editionId e projectId do projeto dedicado conferem. Não existe novo tool, ledger ou execução. A interface nunca recebe caminhos físicos do Windows. Links GitHub são fixados a headSha da origem Git verificada pelo Owner e usam blob/ para arquivos, tree/ para diretórios. Sem checkedOrigin e SHA canônica, mostra referências em texto sem links. O catálogo não é uma autorização: a Task, claim e grants continuam necessários para ferramentas MCP. Operações ordax_devices e a UI de consulta à OrdaX Platform são exclusivas da edição ordax.

Visualmente, a edição Achegue-se aplica em escopo apenas ao body[data-forge-edition=acheguese] a paleta de identidade petróleo e solar declarada pelo projeto em src/index.css. A apresentação base do Forge, dados, componentes, navegação, acessibilidade e timers permanecem únicos. Os nomes de projeto, breadcrumb, título e catálogo vêm do projeto dedicado/manifest selecionado, nunca da constante OrdaX OS.

### Alterações físicas de documentos pelo MCP

A ferramenta pública `repository_document_save` aceita `action: save` (padrão), `remove` ou `move`. A movimentação exige `destination` relativo ao mesmo repositório, inexistente. Exclusão e movimentação exigem documento aberto e limpo, revisão exata, SHA-256 de origem, Git HEAD e claim ativo, com a autoridade Owner existente. Não há ferramentas públicas adicionais nem expansão do catálogo dedicado de 64 ferramentas.

Os recibos internos distinguem escrita, exclusão e movimentação. Uma movimentação comprova ausência da origem e SHA-256 do destino no mesmo recibo; a aceitação de integração exige ambos os caminhos declarados e verificação Git e física. A recuperação de solicitação não repete o efeito. O evento canônico de remoção impede que recibo já reconciliado consuma um documento posteriormente reaberto. Efeitos parciais ou incertos exigem reconciliação, nunca repetição automática.

A interface lê os mesmos recibos e eventos SQLite e diferencia escrita, exclusão e movimentação. A notificação solicita nova leitura, sem afirmar execução GPT ou publicação remota. A movimentação física usa criação exclusiva do destino por hard link e remoção da origem; não é uma transação atômica entre os dois caminhos e não substitui destinos existentes.
