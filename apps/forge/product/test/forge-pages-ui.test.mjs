import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {forgePageInput,forgePageReadback,mountForgePagesUi} from '../desktop/forge-pages-ui.mjs';

test('Page save and conflict notices precede long Markdown and editor fields',()=>{
  const code=readFileSync(new URL('../desktop/forge-pages-ui.mjs',import.meta.url),'utf8');
  assert.match(code,/host\.append\(title\);\s*if\(message\)\{[\s\S]{0,180}host\.append\(status\);[\s\S]{0,70}host\.append\(form\);/);
  assert.match(code,/host\.append\(actions\);\s*if\(message\)\{[\s\S]{0,180}host\.append\(status\);[\s\S]{0,140}element\('article','fd-page-preview fd-markdown'\)/);
  assert.match(code,/renderForgeMarkdown\(preview,selected\.content,\{omitHeading:selected\.title\}\)/);
});

test('Page detail renders only verified Task references and keeps writes MCP-only',()=>{
  const code=readFileSync(new URL('../desktop/forge-pages-ui.mjs',import.meta.url),'utf8');
  const policy=readFileSync(new URL('../src/forge-passive-ui-policy.mjs',import.meta.url),'utf8');
  assert.match(code,/invoke\('project_page_task_links',\{projectId,pageId\}\)/);
  assert.match(code,/result\.projectId!==projectId\|\|result\.pageId!==pageId/);
  assert.match(code,/x\.pageId!==pageId\|\|typeof x\.taskId!=='string'/);
  assert.match(code,/element\('strong','',link\.taskTitle\)/);
  assert.match(code,/referência, não prova de execução/);
  assert.doesNotMatch(code,/invoke\('project_page_task_link_set'/);
  assert.doesNotMatch(policy,/DEDICATED_UI_PAGE_STORAGE=new Set\(\[[^\]]*project_page_task_link_set/);
});

test('Search and cursor UI use one project-scoped list operation with bounded batches',()=>{
  const code=readFileSync(new URL('../desktop/forge-pages-ui.mjs',import.meta.url),'utf8');
  assert.match(code,/forgePagesSearchInput/);
  assert.match(code,/invoke\('project_pages_list',\{projectId,query,limit:25,cursor\}\)/);
  assert.match(code,/invoke\('project_pages_list',\{projectId,query,limit:25\}\)/);
  assert.match(code,/result\.query===query/);
  assert.match(code,/forge_page_cursor_duplicate/);
  assert.match(code,/Carregar mais Pages/);
  assert.doesNotMatch(code,/innerHTML\s*=/);
});

test('Forge Pages editor preserves Markdown bytes and validates strict input limits',()=>{
  const markdown='  # Introdução\n\n- **Primeiro**\n<iframe>não executar</iframe>\n';
  assert.deepEqual(forgePageInput('  Plano da galeria  ',markdown),
    {title:'Plano da galeria',content:markdown});
  assert.throws(()=>forgePageInput('  ',markdown),/forge_page_editor_invalid_input/);
  assert.throws(()=>forgePageInput('Nome\nInjetado',markdown),/forge_page_editor_invalid_input/);
  assert.throws(()=>forgePageInput('P','á'.repeat(32769)),
    /forge_page_editor_invalid_input/,'UTF-8 bytes, not JS string length');
  assert.equal(forgePageInput('P','á'.repeat(32768)).content.length,32768);
});

test('Page editor refreshes a safe live Markdown preview without another write path',()=>{
  const code=readFileSync(new URL('../desktop/forge-pages-ui.mjs',import.meta.url),'utf8');
  const css=readFileSync(new URL('../desktop/ui.css',import.meta.url),'utf8');
  assert.match(code,/renderForgeMarkdown\(preview,draft\.content,\{omitHeading:draft\.title\}\)/);
  assert.match(code,/draft\.title=name\.value;draft\.dirty=true;renderDraftPreview\(\)/);
  assert.match(code,/draft\.content=body\.value;draft\.dirty=true;renderDraftPreview\(\)/);
  assert.match(code,/editorWorkspace\.append\(sourcePane,previewPane\)/);
  assert.match(code,/aria-label','Prévia do conteúdo da Page'/);
  assert.match(css,/\.fd-page-editor-workspace\{display:grid;grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.match(css,/@media\(max-width:900px\)\{\.fd-page-editor-workspace\{grid-template-columns:minmax\(0,1fr\)\}\}/);
  assert.doesNotMatch(code,/innerHTML\s*=|localStorage|indexedDB/);
});

test('Readback requires succeeded receipt, same project and exact immutable revision/hash/content',()=>{
  const input={projectId:'project_a',title:'Página',content:'# Conteúdo'};
  const page={schema:'forge.project-page/1',projectId:'project_a',pageId:'page_a',
    revision:2,sha256:'e'.repeat(64),title:input.title,content:input.content};
  const receipt={status:'succeeded',result:page};
  assert.equal(forgePageReadback(receipt,page,input),true);
  assert.equal(forgePageReadback({...receipt,status:'running'},page,input),false);
  assert.equal(forgePageReadback(receipt,{...page,revision:3},input),false);
  assert.equal(forgePageReadback(receipt,{...page,sha256:'a'.repeat(64)},input),false);
  assert.equal(forgePageReadback(receipt,{...page,projectId:'project_b'},input),false);
  assert.equal(forgePageReadback(receipt,{...page,content:'other'},input),false);
});

test('A Pages view only invokes authorized project read and stops its refresh when left',async()=>{
  let projectId='project_a';
  const calls=[];
  let refreshes=0;
  const view=mountForgePagesUi({
    invoke:async(operation,input)=>{
      calls.push({operation,input});
      return {schema:'forge.project-page-list/1',projectId,query:input.query,pages:[],hasMore:false,nextCursor:null};
    },
    getProjectId:()=>projectId,
    onRefresh:()=>{refreshes++;}
  });
  view.enter();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(calls,[{operation:'project_pages_list',input:{projectId:'project_a',query:'',limit:25}}]);
  assert.ok(refreshes>=1);
  assert.equal(view.leave(),true);
  projectId='project_b';
  view.enter();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(calls.at(-1).input.projectId,'project_b');
  assert.equal(view.leave(),true);
});
