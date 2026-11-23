# Arquitetura canônica do Forge — evolução multi-edição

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