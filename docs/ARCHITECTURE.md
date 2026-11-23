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
