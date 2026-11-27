# Forge Git

Cliente de transporte e leitura do Forge Core; nao e outro executor GPT, banco de Tasks, scheduler ou autoridade de Git. [Arquitetura vigente](../../docs/ARCHITECTURE.md).

A disponibilidade de operacoes depende do catalogo e do Core real. O fluxo antigo de despacho /owner-dispatch foi retirado do Core atual. Nao instruir usuarios a usar essa rota; clientes antigos devem informar indisponibilidade. A eventual remocao de ramos de compatibilidade no cliente exige verificar consumidores e testes. Nao restaurar despacho para satisfazer codigo antigo.

Validacao na raiz do Forge: npm run validate:forge-git. Inicio do cliente: npm run start --prefix apps/forge-git. Distribuicao Windows: npm run build:win --prefix apps/forge-git, sujeita aos gates de [Cutover](../../docs/CUTOVER.md). Historico anterior no Git.
