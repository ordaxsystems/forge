import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {resolveEdition} from '../src/forge-edition-config.mjs';
import {loadForgeEditionWorkspaceGuide,parseForgeEditionWorkspaceGuide}
  from '../src/forge-edition-workspace-guide.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../../..');
const edition=resolveEdition(root,'acheguese');
const clone=value=>JSON.parse(JSON.stringify(value));

test('Achegue-se workspace guide is edition-scoped navigational metadata, not a second lifecycle or grant authority',()=>{
  const guide=loadForgeEditionWorkspaceGuide(root,edition);
  assert.equal(guide.editionId,'acheguese');
  assert.equal(guide.schema,'forge.edition.workspace-guide/2');
  assert.match(guide.workflow.title,/Fluxo obrigatório/);
  assert.deepEqual(guide.workflow.steps.map(x=>x.id),
    ['discover','claim','adapt','verify']);
  assert.match(guide.workflow.summary,/O GPT coordena/);
  assert.match(guide.workflow.summary,/O Forge App apenas armazena/);
  assert.match(guide.workflow.steps[2].description,/corrigir a capacidade no owner Forge/);
  assert.ok(Object.isFrozen(guide.workflow));
  assert.ok(Object.isFrozen(guide.workflow.steps));
  assert.ok(guide.workflow.steps.every(Object.isFrozen));
  assert.equal(guide.sections.length,5);
  const all=guide.sections.flatMap(section=>section.sources.map(item=>item.path));
  assert.ok(all.includes('src/app/config/productModuleRegistry.ts'));
  assert.ok(all.includes('src/app/config/platformCapabilityRegistry.ts'));
  assert.ok(all.includes('docs/08-roadmap/EXECUCAO_MAIN_ONLY.md'));
  assert.ok(all.includes('src/index.css'));
  assert.ok(all.length>=12);
  assert.ok(all.every(p=>!p.startsWith('/')&&!p.includes('..')&&!p.includes('\\')));
  assert.ok(guide.sections.flatMap(x=>x.sources).every(x=>['file','directory'].includes(x.kind)));
  assert.ok(!JSON.stringify(guide).includes('status'));
  assert.ok(!JSON.stringify(guide).includes('grant'));
  assert.equal(loadForgeEditionWorkspaceGuide(root,resolveEdition(root,'ordax')),null);
});

test('workspace guide rejects status fields, injected authority, cross-edition and path traversal',()=>{
  const guide=loadForgeEditionWorkspaceGuide(root,edition);
  const wrongEdition=clone(guide);wrongEdition.editionId='ordax';
  assert.throws(()=>parseForgeEditionWorkspaceGuide(wrongEdition,edition),/forge_workspace_guide_edition_mismatch/);
  const status=clone(guide);status.sections[0].status='active';
  assert.throws(()=>parseForgeEditionWorkspaceGuide(status,edition),/forge_workspace_guide_invalid_section/);
  const grant=clone(guide);grant.grants=['filesystem-write'];
  assert.throws(()=>parseForgeEditionWorkspaceGuide(grant,edition),/forge_workspace_guide_invalid_root/);
  for(const source of ['../.env','src/../.env','C:/secrets','src\\core','src/.hidden','https://example.com']){
    const invalid=clone(guide);invalid.sections[0].sources[0].path=source;
    assert.throws(()=>parseForgeEditionWorkspaceGuide(invalid,edition),/forge_workspace_guide_invalid_source_path/);
  }
  const repeat=clone(guide);repeat.sections[1].id=repeat.sections[0].id;
  assert.throws(()=>parseForgeEditionWorkspaceGuide(repeat,edition),/forge_workspace_guide_duplicate_section/);
  const forged=clone(guide);forged.workflow.executionAuthorized=true;
  assert.throws(()=>parseForgeEditionWorkspaceGuide(forged,edition),
    /forge_workspace_guide_invalid_workflow/);
  const duplicateStep=clone(guide);duplicateStep.workflow.steps[1].id='discover';
  assert.throws(()=>parseForgeEditionWorkspaceGuide(duplicateStep,edition),
    /forge_workspace_guide_workflow_step_duplicate/);
  const missing=clone(guide);delete missing.workflow;
  assert.throws(()=>parseForgeEditionWorkspaceGuide(missing,edition),
    /forge_workspace_guide_invalid_root/);
  const injected=clone(guide);injected.workflow.steps[0].permissions=['filesystem-write'];
  assert.throws(()=>parseForgeEditionWorkspaceGuide(injected,edition),
    /forge_workspace_guide_invalid_workflow_step/);
});
