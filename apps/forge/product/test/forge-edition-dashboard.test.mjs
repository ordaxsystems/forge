import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifiedForgeEditionSourceUrl,forgeEditionConnectionProjection,
  describeRepositoryCatalogUnavailable} from '../desktop/orchestrator-ui.mjs';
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
  assert.match(ui,/call\('project_administrator_snapshot'/);
  assert.match(ui,/recentRepositoryProcesses/);
  assert.match(ui,/recentFileWriteReceipts/);
  assert.match(ui,/taskCompletionVerified|Saída 0 não conclui uma Task/);
  assert.match(ui,/if\(fdView==='evidence'\)void refreshFDEvidence\(\)/);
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



test('Pages navigation reuses the canonical Forge project service with CAS editor and safe Markdown',()=>{
  const html=fs.readFileSync(path.join(root,'apps/forge/product/desktop/ui.html'),'utf8');
  const ui=fs.readFileSync(path.join(root,'apps/forge/product/desktop/orchestrator-ui.mjs'),'utf8');
  const editor=fs.readFileSync(path.join(root,'apps/forge/product/desktop/forge-pages-ui.mjs'),'utf8');
  const css=fs.readFileSync(path.join(root,'apps/forge/product/desktop/ui.css'),'utf8');
  assert.match(html,/data-fd-view="pages"/);
  assert.match(ui,/mountForgePagesUi/);
  assert.match(ui,/forgePages\.render\(list\)/);
  assert.match(ui,/forgePages\.leave\(\)/);
  assert.match(editor,/invoke\('project_pages_list',\{projectId,query,limit:25\}\)/);
  assert.match(editor,/invoke\('project_pages_list',\{projectId,query,limit:25,cursor\}\)/);
  assert.match(editor,/invoke\('project_page_read',\{projectId,pageId\}\)/);
  assert.match(editor,/invoke\(method,payload\)/);
  assert.match(editor,/expectedRevision:current\.expectedRevision/);
  assert.match(editor,/readback|forgePageReadback/);
  assert.match(editor,/node\.textContent=text/);
  assert.doesNotMatch(editor,/innerHTML\s*=/);
  assert.match(editor,/if\(!active\|\|document\.hidden\|\|draft\|\|busy/);
  assert.match(css,/\.fd-page-editor/);
  assert.doesNotMatch(ui,/fdPagesScope|refreshFDPages|fdPageLoadGeneration/);
});

test('Achegue-se App never treats gateway presence as this ChatGPT client binding',()=>{
  const empty=forgeEditionConnectionProjection(null);
  assert.equal(empty.gatewayConnected,false);
  assert.equal(empty.clientBindingVerified,false);
  assert.match(empty.gatewayLabel,/não confirmado/);
  assert.match(empty.accessLabel,/escrita não autorizada/);
  const connected=forgeEditionConnectionProjection({
    remoteGateway:{configured:true,running:true,connected:true,
      catalogSynchronized:true,instanceId:'5441123d-00f8-4707-b67d-6720f0e2ebf7'},
    repositoryReadPortAvailable:true,
    repositoryWritePortAvailable:false,
    repositoryProcessPortAvailable:false
  });
  assert.equal(connected.gatewayConnected,true);
  assert.equal(connected.catalogSynchronized,true);
  assert.equal(connected.clientBindingVerified,false);
  assert.match(connected.clientLabel,/forge_instances_list/);
  assert.match(connected.gatewayLabel,/5441123d/);
  assert.match(connected.accessLabel,/Leitura autorizada/);
  assert.match(connected.accessLabel,/processos não autorizados/);
  const deceptive=forgeEditionConnectionProjection({
    remoteGateway:{configured:true,running:true,connected:false,
      catalogSynchronized:true,instanceId:'not-a-uuid'},
    repositoryReadPortAvailable:false,
    repositoryWritePortAvailable:false,
    repositoryProcessPortAvailable:false
  });
  assert.equal(deceptive.catalogSynchronized,false);
  assert.doesNotMatch(deceptive.gatewayLabel,/instância/);
});

test('repository dashboard explains the exact missing Owner gate without implying access',()=>{
  assert.equal(describeRepositoryCatalogUnavailable({
    available:false,reason:'forge_edition_repository_root_not_selected'
  }), 'Raiz do repositório não vinculada pelo Owner. A atribuição da Task não concede acesso.');
  assert.equal(describeRepositoryCatalogUnavailable({
    available:false,reason:'forge_repository_owner_port_and_grant_required'
  }), 'A porta e o grant do Owner ainda não estão disponíveis nesta instância.');
  assert.equal(describeRepositoryCatalogUnavailable({
    available:false,reason:'unknown_future_reason'
  }), 'Catálogo indisponível nesta instância. Nenhum acesso foi presumido.');
  assert.equal(describeRepositoryCatalogUnavailable({available:true}), '');
  const ui=fs.readFileSync(path.join(root,'apps/forge/product/desktop/orchestrator-ui.mjs'),'utf8');
  assert.match(ui,/fdEmpty\(host,describeRepositoryCatalogUnavailable\(fdRepositoryProof\)\)/);
  assert.match(ui,/describeRepositoryCatalogUnavailable\(response\)/);
});
