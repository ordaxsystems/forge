# Regras canônicas de trabalho no Forge

1. Leia [README](README.md), [arquitetura vigente](docs/ARCHITECTURE.md) e contrato do domínio: [Canvas](docs/FORGE-CANVAS.md) ou [Pages](docs/SPACES-PAGES-ROADMAP.md). [Cutover](docs/CUTOVER.md) trata migração e distribuição.
2. Um produto, um código Core/MCP, perfis isolados. Não duplicar banco, tools, grants, Task, scheduler, documentação normativa ou implementação.
3. Achegue-se: alterações do produto exclusivamente pelas ferramentas Forge-owned expostas no catálogo do OrdaX MCP público (ADR-033) ou pelos documentos/ports Owner-local autorizados; não usar GitHub, terminal ou disco como writer alternativo. O Forge App continua owner da Store, Tasks, claims, semântica e recibos; Platform possui a única entrada pública ChatGPT e faz apenas autenticação, projeção tipada e roteamento. Não registrar um segundo Forge MCP público nem duplicar executor, grants ou banco. Para DEV do Forge, checkout local e outros canais explicitamente autorizados continuam válidos.
4. DEV: reutilizar autoridade Owner já autorizada, sem confirmações redundantes; preservar identidade, escopo, CAS, integridade e recibos.
5. Retomar Task existente e conferir realidade. Não repetir efeito incerto. Preservar alterações alheias; reutilizar cache/processos e evitar rebuilds.
6. Código, schemas, testes e provas atuais prevalecem sobre documentação antiga. Atualizar contrato vigente, não criar handoff normativo paralelo. Histórico no Git.
7. Remover legado após substituir consumidores e validar gates. Não restaurar despacho antigo, executor paralelo ou Groq obrigatório.
8. Trabalho local até autorização de publicação. Distinguir commit local, main remota, versão ativa e homologação.
