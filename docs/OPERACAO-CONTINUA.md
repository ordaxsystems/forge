# Forge — operação contínua (24 h)

Revisão 2026-12-07. Complementa [ARCHITECTURE.md](ARCHITECTURE.md); não altera autoridade, grants nem recibos.

O Forge é passivo por desenho: ele registra, autoriza e verifica, mas não inicia trabalho
sozinho. Operação contínua, portanto, não é um daemon dentro do App — é um conjunto pequeno
de peças externas que garantem que o agente nunca encontre a casa desligada.

## 1. Checkout que o Host serve

| Caminho | Papel | Quem altera |
| --- | --- | --- |
| `Documents\GitHub\_forge-host-live` (branch `ops/forge-host-live`) | checkout **estável** servido pelo Host da edição | só promoção explícita (merge) |
| `Documents\GitHub\forge` | checkout de desenvolvimento | agentes e pessoas, livremente |
| `git worktree add` próprio | trabalho paralelo de cada agente | o agente dono |

**Regra:** nenhum agente troca de branch, faz reset ou checkout no checkout estável. Em
01/12/2026 um agente trocou o branch do checkout compartilhado e a UI servida ao usuário
perdeu funcionalidade no meio da sessão; a separação acima existe por causa disso.

O Host não precisa de `node_modules`: `product/package.json` não declara nenhuma dependência
de runtime, só `devDependencies`. Um worktree novo já é executável.

## 2. Host sempre de pé

`scripts/forge-edition-watchdog.ps1`, registrado por `scripts/register-forge-watchdog-task.ps1`
como a tarefa `ForgeEditionWatchdog-<edição>` (logon + a cada 5 min). O watchdog usa apenas o
`open-edition-ui.ps1` canônico para validar a edição e reconciliar sua janela.

- **Prontidão real:** o Host só é saudável quando o launcher confirma `POST /api/session` e
  `projects_list` com o nome exato do projeto da edição. Um processo Node ou listener TCP, sozinho,
  não comprova serviço HTTP.
- **Falha de start:** quando o launcher cria o Node Host, preserva stdout e stderr em
  `host-startup-<edição>-<timestamp>.out.txt` e `host-startup-<edição>-<timestamp>.err.txt`
  no mesmo diretório de logs, um par por lançamento, mantendo os 5 mais recentes. Se o filho
  sair antes de ficar pronto, o launcher despeja o final do stderr na própria saída do erro
  antes de abortar, então o diagnóstico não se perde no próximo lançamento.
  O stderr também recebe marcadores `FORGE_HOST_STARTUP_STAGE` para sessão, lock, criação da
  aplicação, criação do servidor e conclusão do listen. Isso localiza falhas anteriores à abertura
  HTTP sem iniciar uma segunda instância e sem registrar credenciais.
- **Janela:** se já existe uma janela dedicada apontando para uma porta antiga e ela está em
  segundo plano, o launcher a fecha graciosamente e abre a mesma edição na origem atual, sem roubar
  o foco. Se ela está em primeiro plano, a troca é adiada para o próximo ciclo; se o usuário fechou
  a janela, `ExistingWindowOnly` preserva essa escolha e não abre outra.
- **Ordem da sonda (endurecida em 07/12/2026):** antes de qualquer enumeração pesada, o watchdog
  lê o lock do perfil (`host-process.lock`) e identifica o Host pelo PID registrado; a primeira
  sonda é sempre um GET / direto na porta desse PID, com timeout de 20 s
  (`CheapProbeTimeoutSeconds`). Só se a sonda barata falhar é que o launcher canônico é acionado
  (sondas HTTP com timeout de 15 s, antes 2 s). Um listener TCP ou um processo Node, sozinho,
  continua não provando serviço HTTP — mas uma sonda lenta, sozinha, também não prova morte.
- **Falha persistente:** Host sem resposta HTTP (mesmo com listener) ou sem listener permanece na
  tolerância de `GraceSeconds` (1800 s por padrão). Depois disso, o watchdog espera
  `KillConfirmDelaySeconds` (60 s) e sonda o MESMO PID uma segunda vez (PID + data de criação
  revalidados). Só se as duas rodadas falharem — sonda barata, launcher e segunda sonda — o
  watchdog termina a árvore do PID exato da edição (`taskkill /T /F`), verifica a saída dos PIDs
  e suas datas de criação, e só então chama o launcher canônico. Se o PID sumiu ou foi substituído
  durante a confirmação, nada é morto (`host_probe_kill_aborted_pid_gone`); se o Host respondeu
  na segunda rodada, o ciclo termina sem ação (`host_probe_transient_recovered_after_delay`). Se
  algum processo da árvore permanecer, registra
  `tree_stop_unconfirmed` e não inicia uma segunda instância. O PID e a data de criação de cada
  processo são preservados em um único journal por edição no diretório de logs; os ciclos seguintes
  precisam limpar/confirmar esse journal antes de iniciar outro Host. `-WhatIfOnly` apenas informa
  o estado do journal. O sucesso só é registrado com o marcador de prontidão HTTP do projeto, nunca
  pela existência de uma porta.
- **Incidente de 07/12/2026:** sob CPU ~98%, o launcher (enumeração WMI de todos os processos
  Node + HTTP com timeout de 2 s) falhou 3 vezes contra um Host saudável e o watchdog matou o
  PID 12700 por falso positivo (`host_probe_unresponsive_after_grace`). A tarefa agendada foi
  desligada (`Disable-ScheduledTask`) até a revisão deste endurecimento. O watchdog NÃO deve ser
  reabilitado sem autorização do dono após revisão do PR.
- **Simulação:** `-WhatIfOnly` usa `-ReadinessOnly` para testar a identidade HTTP sem iniciar o Host,
  fechar/abrir janela ou encerrar processos.
- **Desligamento controlado:** antes de fechar o SQLite e liberar o lock do perfil, o Host aguarda
  o `ForgeRepositoryOwnerProcessPort` encerrar as árvores dos filhos que ainda possui. A espera é
  limitada a 10 s, seguida de uma segunda tentativa limitada a 5 s; no Windows o encerramento da
  árvore é feito pelo PID direto com `taskkill /T /F`, e em outros sistemas há SIGTERM seguido de
  SIGKILL. Se algum filho não confirmar o fechamento, o Host registra
  `FORGE_HOST_CHILD_SHUTDOWN_UNCONFIRMED`; seu recibo não vira sucesso e será lido como incerto
  após a próxima inicialização. No caminho abrupto, o watchdog encerra e verifica a árvore do
  processo de forma independente; não depende do Host executar seu handler de desligamento.

## 3. Preview (servidor DEV) sempre de pé

`scripts/forge-preview-supervisor.ps1`, registrado por `scripts/register-forge-preview-task.ps1`
como `ForgePreviewSupervisor-<edição>` (logon+2 min, depois a cada 5 min). Ele só chama
`forge-pen preview ensure`; nada sobe ou morre fora do Forge.
Suas chamadas se identificam como `forge-preview-supervisor` e aparecem na atividade do
Forge (Painel geral), não na do projeto; a reserva da Task continua a mesma e compartilhada.

Dois fatos que obrigam a existir supervisor:

- Um processo do Forge é limitado: `timeoutMs` máximo é 21.600.000 ms (6 h). Mesmo sem
  nenhuma falha, a preview termina em `timed_out` e precisa ser relançada várias vezes por dia.
  Em 01/12/2026 ela vinha morrendo a cada 30 min, que era o `timeoutMs` em uso.
- `state: running` não prova serviço. A prova é `previewListener.verified` em
  `repository_process_status`, que é observação de socket feita pelo próprio Forge. Um processo
  vivo sem listener por mais de 5 min é tratado como travado e substituído.

## 4. Transientes conhecidos

`forge_repository_git_status` falha de forma intermitente com
`forge_repository_git_read_failed` sob carga, e volta a funcionar em segundos. `forge-pen`
tenta a leitura de HEAD até 4 vezes com espera crescente. Qualquer automação nova deve fazer o
mesmo: uma falha isolada dessa leitura não é motivo para abortar um ciclo.

## 5. Onde olhar

- `Documents\GitHub\_forge-ops-logs\watchdog-<edição>-AAAAMMDD.log`
- `Documents\GitHub\_forge-ops-logs\preview-<edição>-AAAAMMDD.log`
- `Get-ScheduledTaskInfo -TaskName 'Forge*'`

Para desligar qualquer das duas:
`Unregister-ScheduledTask -TaskName '<nome>' -Confirm:$false`.

## 6. O que ainda não está coberto

- O agente que executa o ciclo de trabalho (claim → ler → editar → relatar) continua externo e
  ainda não agendado.
- Nada reconcilia sozinho um recibo `uncertain`; isso continua sendo ação do Owner.
- O teste de aceitação isolado com Chromium headless homologou a sessão Host, o iframe
  `credentialless`, isolamento de cookies/DOM, inspeção de componentes, seleção explícita,
  salvamento CAS e HMR sem substituir o iframe. Como o teste é headless, mantém
  `physicalPixelsVerified=false`: não prova foco nativo nem pixels da janela dedicada em uso.
  A janela operacional do Achegue-se continua fechada/não observada; sua renderização real ainda
  precisa de inspeção em uma sessão interativa.
