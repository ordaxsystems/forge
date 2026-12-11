# Regras canônicas de trabalho no Forge

1. Leia [README](README.md), [arquitetura vigente](docs/ARCHITECTURE.md) e contrato do domínio: [Canvas](docs/FORGE-CANVAS.md) ou [Pages](docs/SPACES-PAGES-ROADMAP.md). [Cutover](docs/CUTOVER.md) trata migração e distribuição.
2. Um produto, um código Core/MCP, perfis isolados. Não duplicar banco, tools, grants, Task, scheduler, documentação normativa ou implementação.
3. Achegue-se: alterações de projetos e do próprio Forge exclusivamente pelo Forge MCP autorizado, sempre no mesmo App/Store. No computador do Owner, usar transporte local stdio/loopback com SID Windows e bearer efêmero; esse Host local não depende de Product OAuth nem Supabase. Para ChatGPT remoto, usar a única entrada pública `https://mcp.ordax.com.br/mcp` com OAuth/Platform e o mesmo catálogo Forge. Não usar GitHub, terminal ou disco como writer alternativo; não criar segundo MCP, Store ou executor. Remote Desktop Commander pode fazer bootstrap/recuperação do Host e transportar o stdio MCP, nunca atuar como executor paralelo de trabalho.
4. DEV: reutilizar autoridade Owner já autorizada, sem confirmações redundantes; preservar identidade, escopo, CAS, integridade e recibos.
5. Retomar Task existente e conferir realidade. Não repetir efeito incerto. Preservar alterações alheias; reutilizar cache/processos e evitar rebuilds.
6. Código, schemas, testes e provas atuais prevalecem sobre documentação antiga. Atualizar contrato vigente, não criar handoff normativo paralelo. Histórico no Git.
7. Remover legado após substituir consumidores e validar gates. Não restaurar despacho antigo, executor paralelo ou Groq obrigatório.
8. Trabalho local até autorização de publicação. Distinguir commit local, main remota, versão ativa e homologação.

## Contrato de trabalho das IAs (Forge único — F0)

Vale para qualquer agente (GPT/Muse, Claude, Codex) neste repositório. Definido pelo dono no plano "Forge único"; fonte versionada em `docs/FORGE-UNICO-CONTRATO.md` neste repositório. Em conflito com regras mais antigas deste arquivo, a regra mais restritiva vale até o dono decidir.

**Antes de começar**

1. ✓ **Entrar pelo Forge.** Primeira chamada de toda sessão: `forge_discover` e o handoff do Espaço. Nenhuma ação no PC fora do Forge.
2. **Retomar antes de criar.** Se já existe Task ou Spec para o assunto, continuar nela. Criar uma nova só quando nada existente cobre.
3. **Trabalho grande começa por Spec.** Mais de uma Task ou mais de um dia de trabalho → Spec com requisitos e critérios de aceite, desenho e tasks. Ajuste pequeno → Task direta.
4. ✓ **Reservar antes de mexer.** Sem reserva, sem efeito.

**Durante**

5. ✓ **Trabalhar só no worktree da Task.** O Forge abre worktree e branch com o nome da Task; a IA não cria pastas nem branches por conta própria e nunca troca branch de outro checkout.
6. **Atualizar a Task a cada passo que mude o estado:** começou, descobriu algo, mudou de plano, bloqueou, terminou. Quem chegar depois precisa entender sem perguntar.
7. **Um lugar para cada coisa.** Decisões e conhecimento em Pages ou na Spec do Espaço; nada de documento solto em pasta, nem `.md` novo na raiz do repositório sem Task que peça.
8. ✓ **Não repetir efeito incerto.** Conferir o recibo antes.
9. **Conversar pela Task.** Para pedir algo a outro agente, criar ou comentar uma Task. Duas IAs no mesmo arquivo: quem não tem a reserva espera ou pede.

**Antes de sair**

10. ✓ **Nada órfão.** Toda Task reservada termina em um destes estados: *pronta* (com evidência), *bloqueada* (com motivo e o que falta) ou *devolvida* (com handoff). Toda branch tem Task; todo PR aponta para a Task.
11. ✓ **Pronto é pronto.** Critério de aceite atendido, testes rodados, PR aberto ou mergeado, worktree limpo. "Fiz quase tudo" é *bloqueada*, não *pronta*.
12. ✓ **Limpar o que abriu.** Worktree removido depois do merge; arquivos temporários só na pasta de rascunho do Forge, apagados no fechamento.

**Regra de transição (até a F2):** ver o anexo em `docs/FORGE-UNICO-CONTRATO.md` — ele suspende a forma absoluta da regra 1 até a F2 e expira quando o repositório virar projeto do Forge único.
