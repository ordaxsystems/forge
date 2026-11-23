# Instruções canônicas para trabalho no Forge

1. Leia `README.md`, `docs/ARCHITECTURE.md`, `docs/CUTOVER.md` e o código/testes do owner antes de modificar qualquer coisa.
2. Este repositório é o destino de **um** produto Forge. `ordax-apps` é origem de migração, não deve receber novas features Forge após o corte de ownership. Enquanto não houver corte, não apresentar as duas cópias como igualmente canônicas.
3. Forge MCP é um único código genérico. Edições selecionam um projeto e adaptadores explícitos; nunca duplicam o conjunto de ferramentas, SQLite, dispatcher, claim ledger ou memória.
4. O App só projeta e persiste estado; autoridade para trabalho, claims, execução e efeitos observáveis pertence ao MCP/executor autorizado. Reconciliar ações incertas antes de repetir.
5. Configuração de edição não concede OAuth, filesystem, Git, terminal, Runtime nem acesso cross-project. Esses grants pertencem ao sistema de autorização real de cada cliente.
6. Evite legados, aliases e compatibilidade artificial. Remova código antigo **depois** de substituir os consumidores reais e passar os gates. Preserve histórico no Git, não em duas fontes executáveis.
7. Testes falhando não podem ser ignorados por alteração de thresholds, exclusões ou falsos recibos. Registrar cada gate com evidência e estado real.
8. A edição Achegue-se aponta ao projeto `washingtonmsdj/acheguese`, não move nem copia o seu código para o Forge. Integração OrdaX OS também é por contrato, sem copiar o OS.
9. Mudanças genéricas entram no Core/MCP comum; especificidades ficam nos adaptadores de edição. Não mesclar alterações automaticamente entre projetos.
10. Antes do corte definitivo, repontar documentação, builds, instaladores e consumidores e verificar ausência de referências funcionais à antiga localização.
