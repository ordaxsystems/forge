import test from 'node:test';
import assert from 'node:assert/strict';
import {forgeSpecProgress} from '../desktop/forge-pages-ui.mjs';

test('Spec checklist progress counts only Markdown task items',()=>{
  const spec=[
    '# Objetivo','texto [ ] solto','',
    '# Tarefas','- [ ] Reservar abre worktree','- [x] Fechar limpa','* [X] Triagem','  - [ ] subitem','',
    '1. [ ] lista numerada nao conta','- item comum'].join('\n');
  assert.deepEqual(forgeSpecProgress(spec),{done:2,total:4});
  assert.deepEqual(forgeSpecProgress(''),{done:0,total:0});
  assert.deepEqual(forgeSpecProgress(undefined),{done:0,total:0});
});
