// Physical Chrome acceptance of the Host preview's credential isolation.
// No operational profile, product checkout, or external service is used.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHostBrowserServer} from '../host/host-browser-server.mjs';
import {forgeCanvasDevPlugin} from '../src/forge-canvas-vite.mjs';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {createHash} from 'node:crypto';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const chrome=process.argv[2];
if(!chrome||!process.argv[3])throw Error('Chrome executable and isolated Vite module path required');
const {createServer,build}=await import(pathToFileURL(path.resolve(process.argv[3])).href);
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'forge-preview-chrome-'));
const processId='process_12345678-1234-1234-1234-123456789abc';
// Physical source and SQLite belong exclusively to the temporary fixture.
const fixtureRoot=path.join(profile,'product'),sourceName='src/pages/Fixture.tsx',repository='example/fixture',head='a'.repeat(40);
const sourcePath=path.join(fixtureRoot,sourceName);
await fs.mkdir(path.dirname(sourcePath),{recursive:true});
await fs.writeFile(path.join(fixtureRoot,'index.html'),'<!doctype html><title>Preview fixture</title><button style="position:absolute;left:20px;top:20px;width:160px;height:40px" data-component-path="src/pages/Fixture.tsx" data-component-line="12" data-component-name="Fixture">REAL PREVIEW</button><div style="opacity:0"><button data-component-path="src/pages/Hidden.tsx">Hidden fixture</button></div><script type="module" src="/main.js"></script>');
await fs.writeFile(path.join(fixtureRoot,'main.js'),[
  "import label from './src/pages/Fixture.tsx?raw';",
  "const boot=crypto.randomUUID();const button=document.querySelector('button');",
  "let parentReadable=false;try{parentReadable=!!parent.document.body}catch{};",
  "button.addEventListener('click',()=>fetch('/clicked'));",
  "function render(value,hmr){button.textContent=value;fetch('/probe',{method:'POST',body:JSON.stringify({cookie:document.cookie,parentReadable,rendered:true,label:button.textContent,boot,hmr})});}",
  "render(label,false);if(import.meta.hot)import.meta.hot.accept('./src/pages/Fixture.tsx?raw',mod=>render(mod.default,true));"
].join('\n'));
const original='REAL PREVIEW';await fs.writeFile(sourcePath,original);
const hash=value=>createHash('sha256').update(value).digest('hex');
const store=new Store(path.join(profile,'fixture.sqlite'));
let writes=0;
const service=new OrchestratorService({store,authorize:()=>true,
  repositoryReadPort:{read:async input=>{
    assert.equal(input.repository,repository);assert.equal(input.path,sourceName);
    const content=await fs.readFile(sourcePath,'utf8');return {repository,path:sourceName,content,sha256:hash(content),gitHeadSha:head,ownerGrantVerified:true,source:'forge_native_owner_read_port'};
  }},repositoryWritePort:{write:async input=>{
    assert.equal(input.repository,repository);assert.equal(input.path,sourceName);
    const before=await fs.readFile(sourcePath,'utf8');
    assert.equal(input.expectedHeadSha,head);assert.equal(input.expectedSha256,hash(before));
    await fs.writeFile(sourcePath,input.content);writes++;
    return {verified:true,externalEffectVerified:true,repository,path:sourceName,sha256:hash(await fs.readFile(sourcePath,'utf8')),gitHeadSha:head};
  }}});
let requestSeq=0;const context={actorId:'fixture-owner',clientId:'fixture-gpt',workspaceSessionId:store.getWorkspaceSession().id};
const invoke=(operation,input)=>service.invoke(context,operation,ORCHESTRATOR_TOOLS.find(t=>t.operation===operation)?.readOnly?input:{requestId:'canvas_physical_'+(++requestSeq),...input});
const projectId=(await invoke('project_create',{name:'Canvas fixture',objective:'Test physical shared document'})).result.projectId;
const orchestratorId=(await invoke('orchestrator_create',{projectId,name:'GPT fixture',mission:'Verify fixture edits'})).result.orchestratorId;
const taskId=(await invoke('work_create',{projectId,orchestratorId,title:'Canvas fixture edit'})).result.taskId;
const claim=(await invoke('work_claim',{projectId,taskId,action:'acquire',chatLabel:'Physical fixture'})).result;
const documentScope={projectId,taskId,repository,path:sourceName};
const mutationScope={...documentScope,claimToken:claim.claimToken,claimGeneration:claim.claim.generation};
let probe=null,childCookie=null,chromeProcess,socket,host,product,productClicked=false,port,originProduct;
const wait=async(fn,ms=15000)=>{const end=Date.now()+ms;while(Date.now()<end){try{const v=await fn();if(v)return v;}catch{}await delay(150);}throw Error('physical_preview_timeout');};
try{
  host=createHostBrowserServer({productRoot:root,assetsRoot:path.join(root,'data','assets'),invoke:async()=>({}),readLivePreview:async id=>({schema:'forge.live-preview/1',projectId:id,verified:id===projectId&&Boolean(port),processId,taskId,port,origin:originProduct})});
  const {origin}=await host.listen();
  const probePlugin={name:'forge-fixture-probe',configureServer(server){
    server.middlewares.use((req,res,next)=>{
      if(req.url==='/clicked'){productClicked=true;return res.end('ok');}
      if(req.url==='/'&&req.method==='GET')childCookie=req.headers.cookie??'';
      if(req.url!=='/probe'||req.method!=='POST')return next();
      let body='';req.on('data',chunk=>body+=chunk);
      req.on('end',()=>{probe=JSON.parse(body);res.end('ok');});
    });
  }};
  const config={root:fixtureRoot,configFile:false,plugins:[forgeCanvasDevPlugin({parentOrigin:origin,projectId}),probePlugin]};
  const built=await build({...config,mode:'production',build:{write:false,minify:false}});
  const outputs=(Array.isArray(built)?built:[built]).flatMap(result=>result.output);
  assert.ok(outputs.some(output=>output.fileName==='index.html'));
  assert.ok(outputs.every(output=>!String(output.code??output.source??'').includes('__forge_canvas_dev')));
  console.log('VITE_PRODUCTION_ADAPTER_ABSENT=PASS: real fixture build, no DEV adapter');
  product=await createServer({...config,mode:'development',server:{host:'127.0.0.1',port:0,strictPort:true}});
  await product.listen();port=product.httpServer.address().port;originProduct='http://127.0.0.1:'+port;
  chromeProcess=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--no-proxy-server','--remote-debugging-port=0','--window-size=1000,800','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
  const devPort=await wait(async()=>Number((await fs.readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]));
  const target=await wait(async()=>(await (await fetch('http://127.0.0.1:'+devPort+'/json/list')).json()).find(x=>x.type==='page'));
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let seq=0;const pending=new Map();
  socket.onmessage=e=>{const v=JSON.parse(e.data);const p=pending.get(v.id);if(p){pending.delete(v.id);v.error?p.reject(Error(v.error.message)):p.resolve(v.result);}};
  const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
  const evaluate=async expression=>{const r=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error('cdp_evaluation_failed');return r.result.value;};
  await call('Page.navigate',{url:origin});
  await wait(()=>evaluate('location.href.startsWith('+JSON.stringify(origin)+') && document.readyState==="complete"'));
  assert.equal(await evaluate('("credentialless" in HTMLIFrameElement.prototype)'),true);
  assert.equal(await evaluate('(async()=>{const r=await fetch("/api/session",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});return r.status})()'),200);
  await evaluate('document.cookie="forge_preview_canary=private; path=/";true');
  // Read through the already authorized Host; no per-tab approval or synthetic click.
  await wait(()=>evaluate('document.documentElement.dataset.ordaxHostSession==="ready"'));
  // Headless Chrome has no native foreground window. Model the active fixture tab
  // as focused for DOM inspection only; physicalPixelsVerified remains false.
  const headlessFocus=await evaluate('document.hasFocus()');
  const visibility=await evaluate('document.visibilityState');
  assert.equal(visibility,'visible');
  if(!headlessFocus)await evaluate('Object.defineProperty(document,"hasFocus",{configurable:true,value:()=>true})');
  await evaluate('(()=>{window.ordax.onOrchestratorChanged(()=>{});const b=document.createElement("button");b.id="fixtureInspectionControl";b.textContent="Fixture control";Object.assign(b.style,{position:"fixed",top:"10px",left:"10px",zIndex:"2147483647"});document.body.append(b);return true})()');
  const inspected=await wait(()=>host.inspectBrowserUi());
  assert.equal(inspected.source,'forge_browser_renderer_reported');
  assert.equal(inspected.state.inputValuesIncluded,false);
  assert.equal(inspected.physicalPixelsVerified,false);
  assert.ok(inspected.state.controls.some(c=>c.id==='fixtureInspectionControl'));
  assert.equal(await evaluate('document.querySelector("#hostBrowserInspectToggle")===null'),true);
  console.log('PHYSICAL_CHROME_HOST_UI_INSPECT=PASS: fresh shell read through existing Host authority, no tab permission');
  await evaluate('(()=>{const f=document.createElement("iframe");f.id="canvasFixture";Object.assign(f.style,{position:"fixed",inset:"20px auto auto 20px",width:"700px",height:"500px",zIndex:"2147483647"});f.sandbox="allow-scripts allow-same-origin";window.addEventListener("message",e=>{if(e.origin===location.origin&&e.source===f.contentWindow&&e.data?.type==="forge.canvas.stage/1"){window.canvasFixtureSelection=e.data;const {stageId,projectId,taskId,processId}=e.data;e.source.postMessage({type:"forge.canvas.staged/1",stageId,projectId,taskId,processId,accepted:window.canvasFixtureAccept===true},location.origin)}});f.src='+JSON.stringify('/preview/live?projectId='+projectId+'&processId='+processId)+';document.body.append(f);return true})()');
  await wait(()=>probe);
  assert.equal(probe.rendered,true);
  assert.equal(probe.parentReadable,false);
  assert.equal(probe.cookie,'');
  assert.equal(childCookie,'');
  const changeWidth=value=>evaluate('(()=>{const doc=document.querySelector("#canvasFixture").contentDocument,s=doc.querySelector(".canvas-toolbar select");s.value='+JSON.stringify(value)+';s.dispatchEvent(new Event("change"));return doc.querySelector("iframe").getBoundingClientRect().width})()');
  assert.equal(await changeWidth('390'),390);
  assert.ok(await changeWidth('full')>390);
  console.log('PHYSICAL_CHROME_PREVIEW=PASS: rendered, no Host cookie, no parent DOM access');
  // Exercise the actual shell-to-wrapper-to-product inspection protocol.
  // The fixture frame is temporarily registered under the canonical DOM id.
  await evaluate('(()=>{const old=document.querySelector("#workSurfaceFrame");old.id="fixtureOriginalFrame";document.querySelector("#canvasFixture").id="workSurfaceFrame";document.querySelector("#workSurfacePreview").hidden=false;return true})()');
  const canvasInspection=await wait(async()=>{const result=await host.inspectBrowserUi();return result?.canvas;});
  assert.equal(canvasInspection.projectId,projectId);
  assert.equal(canvasInspection.taskId,taskId);
  assert.equal(canvasInspection.processId,processId);
  assert.equal(canvasInspection.source,'forge_dev_renderer_reported');
  assert.equal(canvasInspection.inputValuesIncluded,false);
  assert.equal(canvasInspection.path,'/');
  assert.ok(canvasInspection.viewport.width>0&&canvasInspection.viewport.height>0);
  assert.ok(!canvasInspection.elements.some(e=>e.source==='src/pages/Hidden.tsx'));
  assert.ok(canvasInspection.elements.some(e=>e.source===sourceName&&e.line===12&&e.tag==='button'));
  await evaluate('(()=>{document.querySelector("#workSurfaceFrame").id="canvasFixture";document.querySelector("#fixtureOriginalFrame").id="workSurfaceFrame";document.querySelector("#workSurfacePreview").hidden=true;return true})()');
  console.log('PHYSICAL_CHROME_CANVAS_INSPECT=PASS: scoped live component hints through existing Host inspection');
  const click=async point=>{assert.ok(point&&point.x>0&&point.y>0);await call('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1});await call('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1});};
  const point=selector=>evaluate('(()=>{const outer=document.querySelector("#canvasFixture"),r=outer.getBoundingClientRect(),x=outer.contentDocument.querySelector('+JSON.stringify(selector)+'),b=x?.getBoundingClientRect();return b&&b.width>0?{x:r.left+b.left+b.width/2+outer.clientLeft,y:r.top+b.top+b.height/2+outer.clientTop}:null})()');
  await click(await wait(()=>point('.canvas-toolbar button:first-child')));
  await wait(()=>evaluate('document.querySelector("#canvasFixture").contentDocument.querySelector(".canvas-toolbar span").textContent==="Clique em um elemento da página"'));
  const productPoint=await evaluate('(()=>{const f=document.querySelector("#canvasFixture"),r=f.getBoundingClientRect(),b=f.contentDocument.querySelector("iframe").getBoundingClientRect();return {x:r.left+b.left+f.clientLeft+40,y:r.top+b.top+f.clientTop+35}})()');
  await click(productPoint);
  await wait(()=>evaluate('document.querySelector("#canvasFixture").contentDocument.querySelector(".canvas-toolbar span").textContent.includes("src/pages/Fixture.tsx:12")'));
  assert.equal(productClicked,false);
  assert.equal(await evaluate('!!window.canvasFixtureSelection'),false);
  await click(await wait(()=>point('.canvas-toolbar button:last-child')));
  const result=await wait(()=>evaluate('window.canvasFixtureSelection'));
  assert.deepEqual(result.selection,{path:'/',tag:'button',source:'src/pages/Fixture.tsx',line:12,component:'Fixture'});
  assert.equal(result.projectId,projectId);assert.equal(result.processId,processId);
  assert.equal(result.taskId,taskId);
  await wait(()=>evaluate('document.querySelector("#canvasFixture").contentDocument.querySelector(".canvas-toolbar span").textContent.includes("seleção não adicionada")'));
  await evaluate('window.canvasFixtureAccept=true');
  await click(await wait(()=>point('.canvas-toolbar button:last-child')));
  await wait(()=>evaluate('document.querySelector("#canvasFixture").contentDocument.querySelector(".canvas-toolbar span").textContent.startsWith("Seleção adicionada ao rascunho")'));
  assert.equal(await evaluate('document.querySelector("#canvasFixture").contentDocument.querySelector(".canvas-toolbar button:last-child").hidden'),true);
  console.log('PHYSICAL_CHROME_CANVAS=PASS: explicit human selection, no product click, bounded source hint and scoped draft intent');
  assert.equal(result.selection.source,sourceName);
  const frameIdentity=await evaluate('(()=>{window.fixtureFrameBefore=document.querySelector("#canvasFixture").contentDocument.querySelector("iframe");return window.fixtureFrameBefore.src})()');
  const opened=await invoke('repository_document_open',mutationScope);
  assert.equal(opened.result.content,original);
  await invoke('repository_document_apply',{...mutationScope,expectedRevision:0,start:0,end:4,text:'LIVE'});
  const first=await invoke('repository_document_snapshot',documentScope);
  assert.equal(first.content,'LIVE PREVIEW');
  await invoke('repository_document_apply',{...mutationScope,expectedRevision:1,start:5,end:12,text:'EDITED'});
  const second=await invoke('repository_document_snapshot',documentScope);
  assert.equal(second.content,'LIVE EDITED');
  assert.equal(await fs.readFile(sourcePath,'utf8'),original);
  await wait(()=>probe?.label===original);
  const initialBoot=probe.boot;
  assert.equal(probe.hmr,false);
  const events=await invoke('repository_document_events',{...documentScope,afterRevision:0});
  assert.deepEqual(events.events.map(e=>e.revision),[1,2]);
  const saved=await invoke('repository_document_save',{...mutationScope,expectedRevision:2});
  assert.equal(saved.externalEffectVerified,true);assert.equal(saved.document.dirty,false);
  assert.equal(writes,1);assert.equal(await fs.readFile(sourcePath,'utf8'),'LIVE EDITED');
  await wait(()=>probe?.label==='LIVE EDITED');
  assert.equal(probe.hmr,true,'real Vite HMR callback required');
  assert.equal(probe.boot,initialBoot,'product module must not reload');
  assert.equal(await evaluate('window.fixtureFrameBefore===document.querySelector("#canvasFixture").contentDocument.querySelector("iframe")'),true);
  assert.equal(await evaluate('window.fixtureFrameBefore.src'),frameIdentity);
  assert.equal(store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
  console.log('PHYSICAL_CHROME_CANVAS_EDIT=PASS: selected source, two persisted draft batches, one CAS save, physical readback and real Vite HMR without product reload or frame replacement');
}finally{
  socket?.close();chromeProcess?.kill();await host?.close();store.close();await product?.close();await delay(500);await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250}).catch(()=>{});
}
