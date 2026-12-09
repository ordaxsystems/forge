# Regras canônicas de trabalho no Forge

1. Leia [README](README.md), [arquitetura vigente](docs/ARCHITECTURE.md) e contrato do domínio: [Canvas](docs/FORGE-CANVAS.md) ou [Pages](docs/SPACES-PAGES-ROADMAP.md). [Cutover](docs/CUTOVER.md) trata migração e distribuição.
2. Um produto, um código Core/MCP, perfis isolados. Não duplicar banco, tools, grants, Task, scheduler, documentação normativa ou implementação.
3. Achegue-se: alterações do produto exclusivamente pelas ferramentas Forge-owned expostas no catálogo do OrdaX MCP público (ADR-033) ou pelos documentos/ports Owner-local autorizados; não usar GitHub, terminal ou disco como writer alternativo. O Forge App continua owner da Store, Tasks, claims, semântica e recibos; Platform possui a única entrada pública ChatGPT e faz apenas autenticação, projeção tipada e roteamento. Não registrar um segundo Forge MCP público nem duplicar executor, grants ou banco. Para DEV do Forge, checkout local e outros canais explicitamente autorizados continuam válidos.
4. DEV: reutilizar autoridade Owner já autorizada, sem confirmações redundantes; preservar identidade, escopo, CAS, integridade e recibos.
5. Retomar Task existente e conferir realidade. Não repetir efeito incerto. Preservar alterações alheias; reutilizar cache/processos e evitar rebuilds.
6. Código, schemas, testes e provas atuais prevalecem sobre documentação antiga. Atualizar contrato vigente, não criar handoff normativo paralelo. Histórico no Git.
7. Remover legado após substituir consumidores e validar gates. Não restaurar despacho antigo, executor paralelo ou Groq obrigatório.
8. Trabalho local até autorização de publicação. Distinguir commit local, main remota, versão ativa e homologação.

## Contrato de trabalho das IAs (Forge único — F0)

Vale para qualquer agente (GPT/Muse, Claude, Codex) neste repositório. Definido pelo dono no plano "Forge único"; cópia de referência no PC do dono em `C:\Users\ordax\Documents\Forge-Plano\PLANO-FORGE-UNICO.md`. Em conflito com regras mais antigas deste arquivo, a regra mais restritiva vale até o dono decidir.

**Antes de começar**
1. Entrar pelo Forge quando o repositório já for um projeto do Forge (`forge_discover` + handoff). Enquanto não for (até a fase F2), seguir a regra de transição abaixo.
2. Retomar antes de criar: se já existe Task, PR ou branch para o assunto, continuar nela.
3. Trabalho grande (mais de uma Task ou mais de um dia) começa por spec: requisitos com critérios de aceite, desenho e tasks.
4. Reservar antes de mexer: sem Task registrada e assumida, sem efeito.

**Durante**
5. Trabalhar só no worktree e na branch da Task. Não criar pastas, clones ou branches avulsas; nunca trocar branch nem fazer reset em checkout de outro agente.
6. Atualizar a Task a cada mudança de estado: começou, descobriu algo, mudou de plano, bloqueou, terminou.
7. Um lugar para cada coisa: decisões em Pages/spec do Forge ou no PR; nada de documento solto nem `.md` novo na raiz sem Task que peça.
8. Não repetir efeito incerto: conferir o recibo ou o estado real antes.
9. Conversar pela Task: pedidos a outro agente viram Task ou comentário; quem não tem a reserva não mexe no mesmo arquivo.

**Antes de sair**
10. Nada órfão: toda Task termina pronta (com evidência), bloqueada (com motivo e o que falta) ou devolvida (com handoff). Toda branch tem Task; todo PR aponta para a Task.
11. Pronto é pronto: critério de aceite atendido, testes rodados, PR aberto ou mergeado, worktree limpo.
12. Limpar o que abriu: worktree removido depois do merge. Apagar qualquer coisa (arquivo, branch, worktree, PR) exige aprovação do dono.

**Regra de transição (até a F2):** repositórios que ainda não estão dentro do Forge usam o fluxo Git normal — um worktree `Documents\GitHub\_wt-<repo>-<frente>` e uma branch por frente, um PR por frente com fase, item e critério de pronto na descrição — e registram o estado em `C:\Users\ordax\Documents\Forge-Plano\ANDAMENTO.md`. Autoridade não muda: READ/WRITE/PROCESS separados, grants, claims, recibos e idempotência continuam valendo.
