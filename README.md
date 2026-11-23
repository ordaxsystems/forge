# Forge

Repositório próprio do produto Forge. **Estado: extração em validação; corte da instalação e dos consumidores ainda não executado.**

O código foi extraído de `ordaxsystems/ordax-apps` (referência inicial da origem: `405c2dce3f08449169553edcb2aed16152386fc9`), filtrando exclusivamente as famílias Forge e Forge Git e preservando o histórico Git pertinente. Não é um fork do sistema operacional.

## Estrutura

- `apps/forge/`: fonte atual do Forge App/Core/MCP (a extração funcional do MCP universal ainda está pendente).
- `apps/forge-git/`: cliente visual de transporte, consumidor do mesmo Core; não é executor paralelo.
- `packages/edition-config/`: contrato verificável e neutro de edição.
- `editions/ordax/`: configuração da edição OrdaX.
- `editions/acheguese/`: configuração da edição Achegue-se.
- `docs/ARCHITECTURE.md`: responsabilidades e invariantes.
- `docs/CUTOVER.md`: progresso real, gates e remoção definitiva da origem.

**Um mesmo MCP em código, não uma única credencial ou um único banco.** Cada edição tem estado, autorização e workspace isolados. Os manifests não habilitam funcionalidades por si: capacidade exige prova no runtime e grants reais.

## Verificações

```sh
npm run validate:editions
npm run validate:app
npm run validate:forge-git
```

A validação lógica integral da nova estrutura passou: **104/104 testes** (edições 4/4, Forge 28/28 e Forge Git 72/72). O baseline da origem tinha 7 falhas por expectativas antigas: quatro exigiam o endpoint `/owner-dispatch` já aposentado. Os testes foram reconciliados para exigir ausência de despacho legado e negar envio indevido; não houve reativação dessa rota. **Teste verde não é E2E físico** das duas edições; o cutover da instalação e da origem continua pendente em `docs/CUTOVER.md`.

## Regras

Não duplicar MCP, SQLite, dispatcher, memória, política ou contratos. Separar integração de projeto por adaptadores explícitos; nunca inferir grants de um nome de edição. Execução feita por GPT/MCP deve publicar recibos verificáveis; status textual não prova efeito físico. Consultar `AGENTS.md` e `docs/ARCHITECTURE.md` antes de modificar código.
