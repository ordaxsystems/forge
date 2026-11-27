import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHostBrowserServer} from '../host/host-browser-server.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');

test('Node Forge Host serves the exact real renderer editor module (no missing-import blank dashboard)',async t=>{
  const html=fs.readFileSync(path.join(productRoot,'desktop','ui.html'),'utf8');
  // Opening a shared draft must reveal the editor before the dashboard KPIs,
  // not bury it below the project overview or behind a separate execution UI.
  const panel=html.indexOf('id="forgeLiveDocuments"');
  const kpis=html.indexOf('id="fdKpis"');
  const header=html.indexOf('id="forgeDedicatedDashboard"');
  assert.ok(panel>header&&kpis>panel,'shared document editor must be in first visible fold');
  assert.match(html,/id="forgeLiveDocumentText"[^>]*readonly/);
  const ui=fs.readFileSync(path.join(productRoot,'desktop','ui.js'),'utf8');
  assert.match(ui,/from '\.\/forge-shared-document-ui\.mjs'/);
  const host=createHostBrowserServer({
    productRoot,assetsRoot:path.join(productRoot,'build'),
    invoke:async()=>({available:true})
  });
  const {origin}=await host.listen();
  t.after(async()=>host.close());
  const module=await fetch(origin+'/forge-shared-document-ui.mjs');
  assert.equal(module.status,200);
  assert.match(module.headers.get('content-type'),/^text\/javascript/);
  assert.match(await module.text(),/mountSharedDocumentViewer/);
  const pages=await fetch(origin+'/forge-pages-ui.mjs');
  assert.equal(pages.status,200,'Pages editor must load through the canonical Host');
  assert.match(pages.headers.get('content-type'),/^text\/javascript/);
  assert.match(await pages.text(),/mountForgePagesUi/);
  const markdown=await fetch(origin+'/forge-markdown-view.mjs');
  assert.equal(markdown.status,200,'Pages and Workbench Markdown renderer must load through the canonical Host');
  assert.match(markdown.headers.get('content-type'),/^text\/javascript/);
  assert.match(await markdown.text(),/renderForgeMarkdown/);
  const original=await fetch(origin+'/ui.js');
  assert.equal(original.status,200);
  const unknown=await fetch(origin+'/desktop/forge-shared-document-ui.mjs');
  assert.equal(unknown.status,401,'do not expose unlisted filesystem routes');
  const unknownPages=await fetch(origin+'/desktop/forge-pages-ui.mjs');
  assert.equal(unknownPages.status,401,'only the explicit Pages route is public');
});
