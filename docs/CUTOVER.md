# Corte do Forge — estado e gates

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
