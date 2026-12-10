# OrdaX Forge — Instalação e upgrade (release 0.2.0-alpha.51)

> Primeira build distribuída do Forge. Canal alpha, Windows 10/11 x64,
> instalador e executável portátil, **sem assinatura**. Esta release nasce como **draft**
> no GitHub — a publicação é uma ação explícita do dono na página da release.

## O que você baixa

Na página de Releases (`github.com/ordaxsystems/forge/releases`):

- `OrdaX-Forge-0.2.0-alpha.51-setup.exe` — o instalador (recomendado): um clique, por usuário, sem direitos de admin
- `OrdaX-Forge-0.2.0-alpha.51.exe` — o aplicativo (portátil, um único arquivo)
- `SHA256SUMS.txt` — hashes SHA-256 dos dois executáveis
- `forge-release.json` — recibo da build (versão, tag, commit, digests)
- `orchestrator-packaged-proof.json` — prova da identidade do pacote

Enquanto a release estiver em draft, só quem tem acesso ao repositório a vê.

## Requisitos

- Windows 10 ou 11, 64 bits.
- Sem direitos de administrador: o app não instala nada no sistema.
- Conexão só para baixar a release; o app em si roda local.

## Verificar antes de executar

Confira o hash do arquivo baixado e compare com `SHA256SUMS.txt`:

```powershell
Get-FileHash OrdaX-Forge-0.2.0-alpha.51.exe -Algorithm SHA256
```

Só execute se o hash conferir **e** o arquivo veio da release oficial.
Um hash diferente significa download corrompido ou arquivo trocado: baixe de novo.

## Instalar (instalador)

1. Baixe o `OrdaX-Forge-0.2.0-alpha.51-setup.exe` da página da release e confira o hash com `SHA256SUMS.txt`.
2. Duplo clique no setup. Não são necessários direitos de admin. O SmartScreen do Windows vai avisar que o app não é assinado: **Mais informações** → **Executar mesmo assim** (só depois de conferir o hash).
3. A instalação é de um clique, em `%LOCALAPPDATA%\Programs\OrdaX Forge`, com atalhos na área de trabalho e no menu Iniciar.
4. Na primeira execução o app cria o perfil em `%LOCALAPPDATA%\OrdaX\Forge` (banco em `data\ordax-forge.sqlite`, sessão e logs).

Para desinstalar: Configurações do Windows → Aplicativos → OrdaX Forge → Desinstalar (ou `Uninstall OrdaX Forge.exe` na pasta de instalação). A desinstalação remove só o aplicativo — os dados são preservados; para apagar também os dados, apague a pasta `%LOCALAPPDATA%\OrdaX\Forge` manualmente, depois de fazer backup.

Se você já usa o portátil: depois de instalar pelo setup e confirmar que o app abre pelo atalho, apague o exe portátil antigo da pasta fixa (por exemplo `C:\Programas\OrdaX Forge`). Manter as duas cópias é manter duas versões do app no PC — a regra do Forge é uma versão só.

## Instalar

1. Crie uma pasta fixa, por exemplo `C:\Programas\OrdaX Forge`.
2. Coloque o `OrdaX-Forge-0.2.0-alpha.51.exe` nela. Não rode o exe de dentro
   de um zip nem de pasta temporária — a pasta fixa é o que permite o upgrade
   depois.
3. Duplo clique. O SmartScreen do Windows vai avisar que o app não é
   assinado: **Mais informações** → **Executar mesmo assim** (só depois de
   conferir o hash).
4. Na primeira execução o app cria o perfil em `%LOCALAPPDATA%\OrdaX\Forge`
   (banco em `data\ordax-forge.sqlite`, sessão e logs). Nada é escrito na
   pasta do exe.

## O que esta release abre

O app portátil abre o **perfil padrão** (`%LOCALAPPDATA%\OrdaX\Forge\data`).
Os projetos do Host de desenvolvimento do dono (edição Achegue-se) ficam em
outro banco (`editions\acheguese\data`) e **não** aparecem no app portátil.
A trava de perfil é por banco de dados, então ela não impede rodar o app e
o Host ao mesmo tempo; mesmo assim, **não rode os dois juntos**: eles
compartilham a mesma raiz de perfil (sessão, supervisor, logs) e o uso
concorrente não é testado.

## Upgrade (instalador)

1. Feche o app.
2. Baixe o setup da nova release e confira o hash.
3. Rode o setup. Ele substitui a versão instalada no lugar — os dados ficam em `%LOCALAPPDATA%\OrdaX\Forge` e nada se perde.
4. Abra o app pelo atalho.

## Upgrade (portátil — caminho alternativo)

1. Feche o app.
2. Baixe o exe da nova release e confira o hash.
3. Substitua o exe antigo pelo novo **na mesma pasta**. Os dados ficam fora da pasta do exe, então nada se perde. Não apague `%LOCALAPPDATA%\OrdaX\Forge` no upgrade.
4. Guarde o exe anterior até confirmar que o novo abre — ele é o seu rollback.
5. Abra o novo exe.

## Rollback

Feche o app e restaure o exe anterior na pasta. Os dados são os mesmos;
o app volta a abrir no perfil existente.

## Desinstalar

1. Feche o app e apague o exe (e a pasta, se vazia).
2. Para apagar também os dados, apague `%LOCALAPPDATA%\OrdaX\Forge` — isso
   remove projetos, tarefas e histórico local. Faça backup antes: copie a
   pasta para outro lugar.

## Limites conhecidos desta alpha

- Sem assinatura: o SmartScreen avisa em toda primeira execução de cada versão.
- Sem atualização automática: cada versão nova é um download manual (ou o update com drain, quando a F6 estiver pronta).
- Sem supervisor de modelo e sem ingresso externo de usuários (seguem desligados).
- Perfil local único; sem multiusuário.
- O gate de distribuição de `docs/CUTOVER.md` segue "não certificado
  integralmente" — a certificação física de instalação/reboot em duas edições
  ainda está pendente.

## Como esta release foi gerada

Workflow `.github/workflows/forge-release.yml`: tag `v0.2.0-alpha.51` →
validação (`version:check` + suíte do produto) → build Windows
(`electron-builder --win portable nsis`: portátil + instalador NSIS) → E2E empacotado → checksums → release
**draft**. A publicação é manual, pelo dono.
