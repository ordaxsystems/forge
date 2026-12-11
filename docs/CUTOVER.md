# Forge — migração e distribuição

**Conectividade canônica:** Forge MCP é um único produto com dois transportes para o mesmo catálogo e a mesma Store. O transporte local Owner-local usa stdio/loopback, SID do Windows e bearer efêmero em RAM; o Host local não cria sessão Product OAuth, não chama Supabase e não inicia gateway remoto. O transporte remoto mantém uma única entrada pública para ChatGPT em `https://mcp.ordax.com.br/mcp`, com OAuth/Platform e projeção tipada do catálogo Forge App. A identidade externa passa a ser Forge MCP sem criar outro Worker, endpoint, Store ou executor. A prontidão remota depende da conectividade do PostgreSQL via Hyperdrive; não contornar OAuth nem os gates de prontidão.

Contrato de arquitetura: [ARCHITECTURE.md](ARCHITECTURE.md). Este documento controla somente a transição de ownership, instalações e gates de distribuição. Não é outra fonte de funcionamento.

Origem histórica: ordaxsystems/ordax-apps, snapshot 405c2dce3f08449169553edcb2aed16152386fc9. Destino: ordaxsystems/forge. Extração preservou 326 commits relevantes, reorganizou apps/forge e apps/forge-git e estabeleceu configuração de edições compartilhada. Baseline inicial 104/104 testes é histórico, não certificado da revisão atual.

## Gates

| Gate | Situação |
| --- | --- |
| Extração de fonte e histórico | Realizada |
| Código genérico e edições | Implementados; manifests e parser único |
| Owner READ/WRITE/PROCESS | Achegue-se DEV comprovado fisicamente em 23/11/2026 |
| Instância e janela dedicada | Achegue-se comprovado; não equivale ao corte de todas as instalações |
| Core/MCP e fluxo visual | Consultar contratos Canvas/Pages e provas atuais |
| E2E físico de duas edições, instalação/reboot e distribuição | Não certificado integralmente |
| Forge CI workflows (Windows/isolation + pinned baseline) | Em PR [forge#89](https://github.com/ordaxsystems/forge/pull/89) |
| Runtime Forge contract pin | Integrado por [ordax-runtime#512](https://github.com/ordaxsystems/ordax-runtime/pull/512), incluindo os gates explícitos de não aplicabilidade de build/install em PRs; o source aponta para ordaxsystems/forge |
| Retirada da cópia de Forge em Apps | Em PR [ordax-apps#641](https://github.com/ordaxsystems/ordax-apps/pull/641); merge depende do CI do Forge |
| Ownership SSOT no OS | Em PR [ordax-os#2693](https://github.com/ordaxsystems/ordax-os/pull/2693) |
| Instaladores e demais consumidores externos | Release alpha 0.2.0-alpha.51 em draft (não publicada); instalador NSIS (por usuário, um clique) construído; validar antes de declarar corte integral |
| Remoção definitiva da origem e código antigo | Depende dos consumidores reais e gates; não declarar concluída |

## Primeira release distribuída (alpha 0.2.0-alpha.51)

- `distributionEnabled` ligado em `apps/forge/product-version.json` e
  `apps/forge/source-lock.json`, com `releaseDate` 2026-12-07; a política de
  versão passa a exigir que flag e data andem juntas (lab: desligado + sem
  data; release: ligado + data real).
- Workflow `.github/workflows/forge-release.yml`: tag `v0.2.0-alpha.51` →
  validação → build portátil → E2E empacotado → release **draft** (não
  publicada). A publicação continua sendo ação explícita do dono.
- Instalação e upgrade: `apps/forge/docs/RELEASE-INSTALL-UPGRADE.md`
  (portátil sem assinatura, perfil em `%LOCALAPPDATA%\OrdaX\Forge`).
- O gate "E2E físico de duas edições, instalação/reboot e distribuição" segue não certificado integralmente; o instalador (NSIS) está construído e o teste de instalação em máquina limpa (T-NSIS-2..5) passa no CI — falta a certificação física de instalação/reboot em duas edições no PC do dono.

## Evidências de migração

- [Gateway](evidence/forge-acheguese-remote-gateway-20261123.json)
- [Seleção de instância](evidence/forge-acheguese-instance-selection-20261123.json)
- [Leitura física de repositório](evidence/forge-acheguese-physical-repository-read-20261123.json)
- [Portas Owner DEV](evidence/forge-acheguese-owner-dev-ports-physical-20261123.json)
- [Desktop](evidence/forge-acheguese-desktop-live-20261123.json)
- [Workspace](evidence/forge-acheguese-workspace-fit-20261123.json)

Esses registros são snapshots datados. Consultar catálogo, perfil, checkout e recibos atuais antes de operar. O histórico anterior deste documento está no Git. Não atualizar origem/remoto, instalar binário comercial ou publicar sem autorização e gates correspondentes.
