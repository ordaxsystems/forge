import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifiedForgeEditionSourceUrl} from '../desktop/orchestrator-ui.mjs';
import {resolveEdition} from '../src/forge-edition-config.mjs';
import {loadForgeEditionWorkspaceGuide} from '../src/forge-edition-workspace-guide.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../../..');
const scope={mode:'dedicated',editionId:'acheguese',
  primaryRepository:'washingtonmsdj/acheguese',name:'Achegue-se'};
const sha='0123456789abcdef0123456789abcdef01234567';
const catalog={available:true,checkedOrigin:true,
  repositories:[{repo:'washingtonmsdj/acheguese',headSha:sha,
    capability:'catalog_only',repositoryAccessGranted:false}]};

test('dedicated source links are immutable Git identities, not guessed main or filesystem grants',()=>{
  const file=verifiedForgeEditionSourceUrl(scope,catalog,
    'src/app/config/productModuleRegistry.ts','file');
  const folder=verifiedForgeEditionSourceUrl(scope,catalog,'src/modules/business','directory');
  assert.equal(file,'https://github.com/washingtonmsdj/acheguese/blob/'+sha+
    '/src/app/config/productModuleRegistry.ts');
  assert.equal(folder,'https://github.com/washingtonmsdj/acheguese/tree/'+sha+
    '/src/modules/business');
  assert.ok(!file.includes('/blob/main/'));
  assert.equal(catalog.repositories[0].repositoryAccessGranted,false,
    'a GitHub navigation link is not an MCP grant');
  for(const invalid of [
    {...catalog,checkedOrigin:false},
    {...catalog,available:false},
    {...catalog,repositories:[{repo:'attacker/acheguese',headSha:sha}]},
    {...catalog,repositories:[{repo:scope.primaryRepository,headSha:'main'}]},
    {...catalog,repositories:[]}
  ])assert.equal(verifiedForgeEditionSourceUrl(scope,invalid,
    'src/app/config/productModuleRegistry.ts'),null);
  for(const invalid of ['../.env','src/.env','src/../file',
    'https://attacker.example','C:\\Windows\\Secret','src/app?redirect=evil'])
    assert.equal(verifiedForgeEditionSourceUrl(scope,catalog,invalid),null);
  assert.equal(verifiedForgeEditionSourceUrl(scope,catalog,'src/core','write'),null);
  assert.equal(verifiedForgeEditionSourceUrl({...scope,mode:'other'},catalog,'src/core'),null);
});

test('Achegue-se guide maps real owners without duplicating lifecycle or exposing OrdaX device tools',()=>{
  const edition=resolveEdition(root,'acheguese');
  const guide=loadForgeEditionWorkspaceGuide(root,edition);
  const html=fs.readFileSync(path.join(root,'apps/forge/product/desktop/ui.html'),'utf8');
  const ui=fs.readFileSync(path.join(root,'apps/forge/product/desktop/orchestrator-ui.mjs'),'utf8');
  assert.match(html,/id="fdSourceMapCard"/);
  assert.match(html,/data-fd-view="architecture"/);
  assert.match(ui,/result\.workspaceGuide\?\.editionId===dedicatedScope\.editionId/);
  assert.match(ui,/dedicatedScope\?\.name/);
  assert.match(ui,/if\(dedicatedScope\?\.editionId!=='ordax'\)return;/);
  assert.match(ui,/entry.displayName\|\|entry.repo/);
  assert.match(ui,/workspaceGuide\.workflow\.steps/);
  assert.match(ui,/fd-workflow-rule/);
  assert.match(ui,/name\.textContent=step\.title/);
  assert.match(ui,/hint\.textContent=step\.description/);
  assert.equal(guide.workflow.steps.length,4);
  assert.equal(guide.sections.length,5);
  assert.deepEqual(guide.sections.map(x=>x.id),
    ['lifecycle','product','domains','platform','delivery']);
  assert.ok(guide.sections.flatMap(x=>x.sources).some(x=>
    x.path==='src/app/config/platformCapabilityRegistry.ts'));
  assert.doesNotMatch(JSON.stringify(guide),/"status":|"grants":|"active":/);
});
