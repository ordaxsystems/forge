import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');

test('same Forge dashboard has opt-in GPT navigation and no second presentation client',()=>{
  const html=read('../desktop/ui.html');
  const ui=read('../desktop/orchestrator-ui.mjs');
  const css=read('../desktop/ui.css');
  assert.match(html,/aria-label="Última apresentação solicitada pelo Forge MCP"/);
  assert.match(html,/id="fdPresentationFollow"[^>]*checked/);
  assert.match(html,/id="fdPresentationStatus"/);
  assert.match(ui,/call\('project_activity',\{projectId:requestedProject\}\)/);
  assert.match(ui,/intent=activity\.presentation/);
  assert.match(ui,/intent\.projectId!==requestedProject/);
  assert.match(ui,/intent\.revision<=lastPresentationRevision/);
  assert.match(ui,/fd\('fdPresentationFollow'\)/);
  assert.match(ui,/api\.onOrchestratorChanged\?\.\(\(\)=>void refreshMcpPresentation\(\)\)/);
  assert.match(ui,/await inspectRequestedProject\(\);[\s\S]*?api\.onOrchestratorChanged\?\.\(\(\)=>\{\s*refreshRequested=true;[\s\S]*?await refreshMcpPresentation\(\);/);
  assert.match(ui,/\bif\(fdView==='memory'\)void refreshFDMemory\(\)/);
  assert.match(ui,/forgePages\.presentPage\(intent\.pageId\)/);
  assert.match(ui,/forgePages\.leave\(\)/);
  assert.match(ui,/forge:presentation:task/);
  assert.match(ui,/const wantsPreview=intent\.view==='preview'/);
  assert.match(ui,/fdView=wantsPreview\?'workbench':intent\.view/);
  assert.match(ui,/Última solicitação MCP →/);
  assert.match(ui,/if\(wantsPreview\)\{\s*await onSelectRightPane\('preview',intent\.previewPath\?\?null\)/);
  assert.match(css,/body\.forge-full-height-workspace #fdPresentationStatus\{\s*flex:0 1 420px;min-width:160px;max-width:420px;overflow:hidden;/);
  // work_list returns Work.id, not Work.taskId: the visible highlight must
  // resolve the actual selected Task instead of silently remaining idle.
  assert.match(ui,/fdWorks=works\.map\(work=>\(\{taskId:work\.id,/);
  assert.match(ui,/renderFDDashboard\(\)/);
  assert.match(css,/\.fd-mcp-presentation/);
  assert.doesNotMatch(ui,/innerHTML\s*=/);
});

test('live editor follows only an exact Task and never substitutes another document',()=>{
  const live=read('../desktop/forge-shared-document-ui.mjs');
  const pages=read('../desktop/forge-pages-ui.mjs');
  assert.match(live,/presentedTaskId/);
  assert.match(live,/docs\.find\(d=>d\.taskId===presentedTaskId\)/);
  assert.match(live,/Nenhum documento dessa Task foi aberto/);
  assert.match(live,/forge:presentation:task/);
  assert.match(live,/api\.orchestratorInvoke\('repository_document_snapshot'/);
  assert.match(live,/api\.orchestratorInvoke\('project_activity'/);
  assert.match(live,/Recibo sem resultado confirmado/);
  assert.match(live,/não verificado/);
  assert.match(pages,/async function presentPage\(pageId\)/);
  assert.match(pages,/if\(!active\|\|!scope\|\|draft\|\|busy\|\|outcomeUncertain\)return false/);
  assert.match(pages,/return Object\.freeze\(\{render,enter,leave,presentPage,refresh:poll\}\)/);
});

test('canonical event refresh renders history and visible evidence without resetting a human directive draft',()=>{
  const ui=read('../desktop/orchestrator-ui.mjs');
  assert.match(ui,/activity\.recentActivity/);
  assert.match(ui,/activity\.workUpdates/);
  assert.match(ui,/existingEditor\.dataset\.dirty/);
  assert.match(ui,/if\(fdView==='evidence'\)await refreshFDEvidence\(\)/);
  assert.match(ui,/if\(fdView==='pages'\)await forgePages\.refresh\(\)/);
  assert.match(ui,/observedTasks\.get\(work\.id\)\?\.claim/);
});
