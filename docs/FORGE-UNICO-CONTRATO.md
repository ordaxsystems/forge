# Contrato de trabalho das IAs — Forge único (F0)

Fonte: plano "Forge único", 09/12/2026, @Washington Silva.
Este arquivo é a fonte versionada do contrato. Os `AGENTS.md` dos repositórios
ativos apontam para cá; nenhuma cópia local no PC é fonte. Em divergência
entre este arquivo e qualquer cópia inline nos `AGENTS.md`, vale este arquivo.
As cópias inline são espelhos desta versão; mudança futura no contrato passa
por PR neste arquivo primeiro.

Valem para qualquer agente, em qualquer Espaço. O Forge passa a fazer cumprir
as regras que dá para verificar (marcadas com ✓); as outras são revisadas no
fechamento da Task.

> Estado de verificação (09/12/2026, Frentes 1 e 14): os ✓ acima são o estado
> alvo definido pelo dono. Hoje, verificados em código: a regra 4 é cumprida
> (`work_claim` exigido pelas tools de escrita) e a regra 8 é cumprida
> (recibos idempotentes; `work_accept` só com recibo exato pré-declarado).
> A regra 5 é parcial (o worktree automático no claim é opt-in,
> `FORGE_AUTO_TASK_WORKTREE=1`, default desligado). As regras 10, 11 e 12 não
> têm verificação automática hoje — são revisão no fechamento da Task (a
> verificação automática de "toda branch tem Task" é o portão da F4). As
> regras 1, 2, 3, 6, 7 e 9 são procedurais e se verificam no histórico da
> Task. Nenhuma regra sem prova foi marcada como cumprida automaticamente.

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

## Anexo — regra de transição (até a F2)

Enquanto este anexo vigorar, ele suspende a forma absoluta da regra 1 para o
repositório em questão. Repositórios que ainda não estão dentro do Forge usam
o fluxo Git normal — um worktree `Documents\GitHub\_wt-<repo>-<frente>` e uma
branch por frente, um PR por frente com fase, item e critério de pronto na
descrição — e registram o estado em
`C:\Users\ordax\Documents\Forge-Plano\ANDAMENTO.md`. Autoridade não muda:
READ/WRITE/PROCESS separados, grants, claims, recibos e idempotência continuam
valendo.

Este anexo expira na F2: quando o repositório virar projeto do Forge único,
a regra 1 passa a valer sem exceção e este anexo é apagado.
