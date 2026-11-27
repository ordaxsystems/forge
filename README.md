# Forge

Ambiente de desenvolvimento e trabalho persistente, com GPT/Forge MCP, Tasks, Pages, editor compartilhado e Canvas. Um produto, um núcleo de código, edições com estado e escopo separados.

## Comece aqui

- [Arquitetura e funcionamento](docs/ARCHITECTURE.md): contrato vigente para usuários, desenvolvedores e IA; módulos, conexões, autoridade e operação.
- [Canvas](docs/FORGE-CANVAS.md): protocolo visual, fluxo de edição, requisitos e aceitação.
- [Spaces e Pages](docs/SPACES-PAGES-ROADMAP.md): contrato e evolução dessa área.
- [Cutover](docs/CUTOVER.md): distribuição, migração e evidências; não define uma arquitetura alternativa.
- [AGENTS.md](AGENTS.md): regras de trabalho.

## Desenvolvimento local

A edição Achegue-se operacional usa o mesmo Core/MCP do Forge. Abra a janela do Host Owner existente pelo launcher:

```powershell
powershell -NoProfile -File apps/forge/product/scripts/open-edition-ui.ps1 -Edition acheguese -NoHostStart
```

Para inicializar um Host Owner autorizado, consulte a seção de operação da arquitetura. Não inicie um segundo Core para a mesma edição. Um Host passivo pode ser usado em testes isolados, sem inferir grants.

```sh
npm run validate:editions
npm run validate:app
npm run validate:forge-git
```

Estado de execução: consultar catálogo MCP, handoff, Git, recibos e processo atuais. Teste aprovado não equivale a implantação. A edição DEV local não é publicação de produção.
