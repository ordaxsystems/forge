import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {HOST_BROWSER_METHODS,createHostBrowserServer} from '../host/host-browser-server.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
function rawRequest(url,options={}) {
  return new Promise((resolve,reject)=>{
    const request=http.request(new URL(url),options,response=>{
      const chunks=[];response.on('data',chunk=>chunks.push(chunk));
      response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,body:Buffer.concat(chunks).toString('utf8')}));
    });
    request.on('error',reject);request.end(options.body);
  });
}

test('host serves only the current UI allowlist with a restrictive browser policy',async()=>{
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null});
  const {origin}=await server.listen();
  try {
    const page=await fetch(`${origin}/`);
    assert.equal(page.status,200);
    assert.match(page.headers.get('content-security-policy'),/default-src 'none'/);
    assert.match(page.headers.get('x-frame-options'),/DENY/);
    assert.match(await page.text(),/host-browser-bridge\.js/);
    const ui=await fs.readFile(path.join(productRoot,'desktop','ui.html'),'utf8');
    const css=await fs.readFile(path.join(productRoot,'desktop','ui.css'),'utf8');
    assert.match(ui,/<footer class="left-footer">[\s\S]*<details id="hostBrowserControls" class="host-browser-controls"[\s\S]*<\/footer>/);
    assert.doesNotMatch(css,/\.host-browser-controls\{position:fixed/);
    // The Work rail shares the right-hand tabbed workspace with execution,
    // preview, files and provider; a hidden contextPanel must never mask them.
    assert.ok(ui.indexOf('id="contextPanel"')<ui.indexOf('id="orchestratorWorkRail"'));
    assert.match(css,/body\.orchestrator-focus #contextRail>\.right-pane-tabs\{\s*display:grid!important/);
    assert.match(css,/body\.orchestrator-focus #contextRail>#contextPanel:not\(\[hidden\]\)\{display:flex!important\}/);
    assert.match(css,/body\.orchestrator-focus #contextRail>#contextPanel\[hidden\]\{display:none!important\}/);
    assert.match(css,/body\.orchestrator-focus #contextPanel>:not\(#orchestratorWorkRail\)\{display:none!important\}/);
    assert.doesNotMatch(css,/#contextRail>:not\(#orchestratorWorkRail\)/);
    assert.match(css,/\.app-settings-dialog\{width:min\(880px,calc\(100vw - 44px\)\)/);
    assert.match(css,/\.app-settings-dialog \[hidden\]\{display:none!important\}/);
    assert.match(css,/\.forge-settings-field-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
    assert.match(ui,/id="forgeLocalMcpPanel"/);
    assert.match(ui,/id="forgeRemoteGatewayState"/);
    assert.match(ui,/id="forgeProductConnect"/);
    assert.doesNotMatch(ui,/forgeProductEmail|forgeProductCode|forgeProductVerifyCode/);
    const pending=[...ui.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)].map(m=>new URL(m[1],origin+'/').pathname);
    const checked=new Set();
    for(const route of pending) {
      if(checked.has(route))continue;
      checked.add(route);
      const response=await fetch(`${origin}${route}`);
      assert.equal(response.status,200,`missing host UI module ${route}`);
      const source=await response.text();
      for(const match of source.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g)) {
        if(!match[1].startsWith('.'))continue;
        const imported=new URL(match[1],`http://127.0.0.1${route}`).pathname;
        if(!checked.has(imported))pending.push(imported);
      }
    }
    assert.equal((await fetch(`${origin}/api/invoke`)).status,401);
    const started=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const cookie=started.headers.get('set-cookie').split(';',1)[0];
    const unlisted=await fetch(`${origin}/desktop/main.mjs`,{headers:{Cookie:cookie}});
    assert.equal(unlisted.status,404);
  } finally {await server.close();}
});

test('host prefers a stable loopback port and falls back only when it is occupied',async()=>{
  const reserve=http.createServer();
  await new Promise((resolve,reject)=>{reserve.once('error',reject);reserve.listen(0,'127.0.0.1',resolve);});
  const preferredPort=reserve.address().port;
  await new Promise(resolve=>reserve.close(resolve));
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null});
  try{
    const preferred=await server.listen(preferredPort);
    assert.equal(preferred.port,preferredPort);
    assert.equal(preferred.usedFallback,false);
    await server.close();
  }finally{await server.close().catch(()=>{});}

  const blocker=http.createServer();
  await new Promise((resolve,reject)=>{blocker.once('error',reject);blocker.listen(preferredPort,'127.0.0.1',resolve);});
  const fallbackServer=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null});
  try{
    const fallback=await fallbackServer.listen(preferredPort);
    assert.equal(fallback.preferredPort,preferredPort);
    assert.equal(fallback.usedFallback,true);
    assert.notEqual(fallback.port,preferredPort);
    assert.equal((await fetch(fallback.origin+'/')).status,200);
  }finally{
    await fallbackServer.close();
    await new Promise(resolve=>blocker.close(resolve));
  }
});

test('host requires same-origin browser bootstrap and recovers a browser session safely',async()=>{
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null});
  const {origin}=await server.listen();
  try {
    const blocked=await fetch(`${origin}/api/session`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    assert.equal(blocked.status,403);
    const started=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    assert.equal(started.status,200);
    const cookie=started.headers.get('set-cookie').split(';',1)[0];
    const status=await fetch(`${origin}/api/invoke`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({method:'workspace',args:[]})});
    assert.equal(status.status,200);
    const second=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    assert.equal(second.status,200);
    assert.notEqual(second.headers.get('set-cookie').split(';',1)[0],cookie);
  } finally {await server.close();}
});

test('host reclaims idle browser slots under pressure but preserves active sessions',async()=>{
  let now=1_000_000;
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null,clock:()=>now});
  const {origin}=await server.listen();
  const create=()=>fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
  try {
    const cookies=[];
    for(let i=0;i<64;i++){
      const response=await create();
      assert.equal(response.status,200);
      cookies.push(response.headers.get('set-cookie').split(';',1)[0]);
    }
    assert.equal((await create()).status,429,'active sessions retain their capacity');
    now+=45*60_000;
    const keep=await fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookies[0]},body:'{}'});
    assert.equal(keep.status,200);
    now+=20*60_000;
    assert.equal((await create()).status,200,'idle slots are reclaimed');
    assert.equal((await fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookies[0]},body:'{}'})).status,200);
    assert.equal((await fetch(origin+'/api/invoke',{headers:{Cookie:cookies[1]}})).status,401,'reclaimed token has no access');
  }finally{await server.close();}
});

test('a live browser event stream keeps its session during capacity recovery',async()=>{
  let now=1_000_000;
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null,clock:()=>now});
  const {origin}=await server.listen();
  const create=()=>fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
  let reader;
  try {
    const first=await create();
    assert.equal(first.status,200);
    const cookie=first.headers.get('set-cookie').split(';',1)[0];
    const stream=await fetch(origin+'/api/events',{headers:{Cookie:cookie}});
    reader=stream.body.getReader();
    await reader.read();
    for(let i=1;i<64;i++)assert.equal((await create()).status,200);
    now+=61*60_000;
    assert.equal((await create()).status,200,'abandoned sessions yield a free slot');
    const recovered=await fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:'{}'});
    assert.equal(recovered.status,200);
    assert.equal(recovered.headers.get('set-cookie').split(';',1)[0],cookie);
    server.publish('orchestrator-changed',{source:'continuity'});
    const frame=new TextDecoder().decode((await reader.read()).value||new Uint8Array());
    assert.match(frame,/event: orchestrator-changed/);
  }finally{await reader?.cancel().catch(()=>{});await server.close();}
});

test('retired model-provider callback returns 410 without consuming authorization codes',async()=>{
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null});
  const {origin}=await server.listen();
  try {
    const started=await fetch(origin+'/api/session',{method:'POST',
      headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const cookie=started.headers.get('set-cookie').split(';',1)[0];
    const callback=origin+'/auth/callback?code=single-use-secret-code&state=old';
    const response=await fetch(callback,{headers:{Cookie:cookie},redirect:'manual'});
    assert.equal(response.status,410);
    assert.deepEqual(await response.json(),{error:'model_provider_oauth_removed'});
    assert.equal(response.headers.get('location'),null);
    const anonymous=await fetch(callback,{redirect:'manual'});
    assert.equal(anonymous.status,401);
  } finally {await server.close();}
});

test('host maps only declared UI methods to existing handlers and sanitizes results',async()=>{
  const calls=[];
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async(...args)=>{
    calls.push(args);return {id:'task-1',api_key:'must-not-leak',local_path:'C:/private/file',nested:{safe:true}};
  }});
  const {origin}=await server.listen();
  try {
    const started=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const cookie=started.headers.get('set-cookie').split(';',1)[0];
    const invoke=async payload=>fetch(`${origin}/api/invoke`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(payload)});
    const response=await invoke({method:'orchestratorInvoke',args:['project_list',{limit:20}]});
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{id:'task-1',nested:{safe:true}});
    assert.equal(calls[0][0],'orchestratorInvoke');
    assert.equal(calls[0][1],'ordax:orchestrator:invoke');
    assert.deepEqual(calls[0][2],[{operation:'project_list',input:{limit:20}}]);
    assert.equal((await invoke({method:'arbitraryEval',args:[]})).status,404);
    const preload=await fs.readFile(path.join(productRoot,'desktop','preload.cjs'),'utf8');
    const bridge=await fs.readFile(path.join(productRoot,'desktop','host-browser-bridge.js'),'utf8');
    const hostOnlyMethods=new Set(['chatgptPlanStatus','chatgptPlanLogin','chatgptPlanDisconnect','forgeUserNoteCreate']);
    for(const method of Object.keys(HOST_BROWSER_METHODS)) {
      if(hostOnlyMethods.has(method))assert.doesNotMatch(preload,new RegExp(`^\\s{2}${method}:`,'m'),`${method} is a Host-only method`);
      else assert.match(preload,new RegExp(`^\\s{2}${method}:`,'m'),`missing native UI method ${method}`);
      assert.match(bridge,method==='chatgptPlanLogin'?/api\.chatgptPlanLogin\s*=/:new RegExp(`\\b${method}:`),`missing host UI method ${method}`);
    }
  } finally {await server.close();}
});

test('host rejects forged Host and cross-origin write requests',async()=>{
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null});
  const {origin}=await server.listen();
  try {
    const claimed=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const cookie=claimed.headers.get('set-cookie').split(';',1)[0];
    const forged=await rawRequest(`${origin}/api/invoke`,{method:'POST',headers:{Host:'attacker.example',Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:'{}'});
    assert.equal(forged.status,421);
    const crossOrigin=await fetch(`${origin}/api/invoke`,{method:'POST',headers:{Origin:'https://attacker.example','Content-Type':'application/json',Cookie:cookie},body:'{}'});
    assert.equal(crossOrigin.status,403);
  } finally {await server.close();}
});

test('host confirmation stays bound to its session and resolves only an explicit owner choice',async()=>{
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null});
  const {origin}=await server.listen();
  let reader;
  try {
    const claimed=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const cookie=claimed.headers.get('set-cookie').split(';',1)[0];
    const stream=await fetch(`${origin}/api/events`,{headers:{Cookie:cookie}});
    reader=stream.body.getReader();
    await reader.read();
    const confirmation=server.confirm({title:'Enviar mensagem',message:'Confirme o envio',detail:'Texto exato',approveLabel:'Enviar'},{timeoutMs:3000});
    let frame='';
    while(!frame.includes('event: confirm'))frame+=new TextDecoder().decode((await reader.read()).value||new Uint8Array());
    const payload=JSON.parse(frame.split('data: ')[1].split('\n')[0]);
    assert.equal(payload.approveLabel,'Enviar');
    const otherSession=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const otherCookie=otherSession.headers.get('set-cookie').split(';',1)[0];
    const denied=await fetch(`${origin}/api/confirmation`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:otherCookie},body:JSON.stringify({id:payload.id,approved:true})});
    assert.equal(denied.status,409);
    const approved=await fetch(`${origin}/api/confirmation`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({id:payload.id,approved:true})});
    assert.equal(approved.status,200);
    assert.equal(await confirmation,true);
  } finally {await reader?.cancel().catch(()=>{});await server.close();}
});

test('host shutdown runs only for an authenticated same-origin browser session',async()=>{
  let shutdownCalls=0;
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null,onShutdown:()=>shutdownCalls++});
  const {origin}=await server.listen();
  try {
    const started=await fetch(`${origin}/api/session`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const cookie=started.headers.get('set-cookie').split(';',1)[0];
    const blocked=await fetch(`${origin}/api/shutdown`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    assert.equal(blocked.status,401);
    const response=await fetch(`${origin}/api/shutdown`,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:'{}'});
    assert.equal(response.status,202);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(shutdownCalls,1);
  } finally {await server.close();}
});

test('edition Host derives branding from manifest without a second UI or source module',async()=>{
  const original=createHostBrowserServer({
    productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null
  });
  const edition=createHostBrowserServer({
    productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null,
    presentationName:'Forge Achegue-se'
  });
  const a=await original.listen(),b=await edition.listen();
  try{
    const sourceA=await (await fetch(a.origin+'/src/product-brand.mjs')).text();
    const responseB=await fetch(b.origin+'/src/product-brand.mjs');
    const sourceB=await responseB.text();
    assert.match(sourceA,/PRODUCT_NAME = 'OrdaX Forge'/);
    assert.match(sourceB,/PRODUCT_NAME = "Forge Achegue-se"/);
    assert.match(sourceB,/PRODUCT_SHORT_NAME = 'Forge'/);
    assert.doesNotMatch(sourceB,/bearer|authorization|sessionId/i);
    assert.match(responseB.headers.get('content-security-policy'),/default-src 'none'/);
    assert.equal((await fetch(b.origin+'/ui.js')).status,200);
    const editionPage=await fetch(b.origin+'/');
    assert.equal(editionPage.status,200);
    assert.match(await editionPage.text(),/<title>Forge Achegue-se<\/title>/);
    const defaultPage=await (await fetch(a.origin+'/')).text();
    assert.match(defaultPage,/<title>OrdaX Forge<\/title>/);
  }finally{await original.close();await edition.close();}
  assert.throws(()=>createHostBrowserServer({
    productRoot,assetsRoot:path.join(productRoot,'data','assets'),
    invoke:async()=>null,presentationName:''
  }),/forge_host_presentation_name_invalid/);
});


test('live Preview is authenticated, scoped to the current verified process and exact origin',async()=>{
  const projectId='project_preview-fixture',processId='process_12345678-1234-1234-1234-123456789abc';
  let proof={schema:'forge.live-preview/1',projectId,processId,port:5175,origin:'http://127.0.0.1:5175',verified:true};
  let calls=0;
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null,
    readLivePreview:async id=>{calls++;return id===projectId?proof:null;}});
  const {origin}=await server.listen();
  const url=origin+'/preview/live?projectId='+projectId+'&processId='+processId;
  try{
    assert.equal((await fetch(url)).status,401);
    assert.equal(calls,0);
    const session=await fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const cookie=session.headers.get('set-cookie').split(';',1)[0],headers={Cookie:cookie};
    assert.equal((await fetch(url,{headers:{...headers,'Sec-Fetch-Site':'same-site'}})).status,403);
    const status=await fetch(origin+'/api/live-preview?projectId='+projectId,{headers});
    assert.deepEqual(await status.json(),{schema:proof.schema,projectId,verified:true,processId,port:5175});
    const frame=await fetch(url,{headers});
    assert.equal(frame.status,200);
    assert.match(frame.headers.get('content-security-policy'),/frame-src http:\/\/127\.0\.0\.1:5175;/);
    assert.equal(frame.headers.get('x-frame-options'),'SAMEORIGIN');
    assert.match(await frame.text(),/f\.credentialless=true/);
    const route=await fetch(url+'&path='+encodeURIComponent('/ba/salvador'),{headers});
    assert.equal(route.status,200);
    assert.match(await route.text(),/f\.src="http:\/\/127\.0\.0\.1:5175\/ba\/salvador"/);
    for(const path of ['//evil.example','/../secret','/a?token=secret','/a#x','/a%2fb','/a\\b'])
      assert.equal((await fetch(url+'&path='+encodeURIComponent(path),{headers})).status,400);
    assert.equal((await fetch(url+'&path=/a&path=/b',{headers})).status,400);
    assert.equal((await fetch(url+'&path='+encodeURIComponent('/ba\n'),{headers})).status,400);
    assert.equal((await fetch(url.replace(processId,'process_aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),{headers})).status,404);
    assert.equal((await fetch(url.replace(projectId,'project_other'),{headers})).status,404);
    proof={...proof,origin:'http://127.0.0.1:8000'};
    assert.equal((await fetch(url,{headers})).status,404);
    proof={...proof,origin:'http://127.0.0.1:5175',verified:false};
    assert.equal((await fetch(url,{headers})).status,404);
    assert.equal((await (await fetch(origin+'/api/live-preview?projectId='+projectId,{headers})).json()).verified,false);
    proof={...proof,reason:'forge_preview_no_live_process'};
    assert.deepEqual(await (await fetch(origin+'/api/live-preview?projectId='+projectId,{headers})).json(),
      {schema:'forge.live-preview/1',projectId,verified:false,reason:'forge_preview_no_live_process'});
    proof={...proof,reason:'private-path'};
    assert.equal((await (await fetch(origin+'/api/live-preview?projectId='+projectId,{headers})).json()).reason,'forge_preview_verification_failed');
  }finally{await server.close();}
});

test('browser shell inspection is a fresh bounded read tied to one session and one request',async()=>{
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null});
  const {origin}=await server.listen();
  const session=async()=>{
    const r=await fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    return r.headers.get('set-cookie').split(';',1)[0];
  };
  const post=(cookie,body)=>fetch(origin+'/api/ui-inspection',{method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)});
  const open=async cookie=>{
    const r=await fetch(origin+'/api/events',{headers:{Cookie:cookie}});
    const reader=r.body.getReader();await reader.read();return reader;
  };
  const event=async reader=>{
    const chunk=new TextDecoder().decode((await reader.read()).value);
    assert.match(chunk,/event: ui-inspection/);
    return JSON.parse(chunk.split('data: ')[1].split('\n')[0]);
  };
  let reader,other;
  try{
    assert.deepEqual(await server.inspectBrowserUi(),{available:false,
      reason:'forge_browser_inspection_requires_one_authorized_tab',physicalPixelsVerified:false});
    const cookie=await session(),foreign=await session();
    reader=await open(cookie);
    let result=server.inspectBrowserUi(),request=await event(reader);
    assert.deepEqual(await server.inspectBrowserUi(),{available:false,
      reason:'forge_browser_inspection_already_in_progress',physicalPixelsVerified:false},
    'no competing request');
    assert.equal((await post(foreign,{id:request.id,clientId:request.clientId,
      focused:true,visible:true,available:false})).status,409);
    assert.equal((await post(cookie,{id:request.id,clientId:request.clientId,
      focused:true,visible:true,available:false})).status,200);
    assert.equal(await result,null,'browser denied');
    result=server.inspectBrowserUi();request=await event(reader);
    const state={schema:'ordax.forge.app-ui-dom/1',title:'Forge',inputValuesIncluded:false,
      viewport:{width:1000,height:800},headings:[{tag:'h1',text:'Canvas'}],
      controls:[{index:0,tag:'button',label:'Preview',value:'SECRET',options:[{value:'SECRET'}]}],
      scrollable:[],cookie:'SECRET'};
    assert.equal((await post(cookie,{id:request.id,clientId:request.clientId,
      focused:true,visible:true,available:true,state})).status,200);
    const proof=await result;
    assert.equal(proof.source,'forge_browser_renderer_reported');
    assert.match(proof.revision,/^[a-f0-9]{64}$/);
    assert.equal(proof.physicalPixelsVerified,false);
    assert.equal(proof.nativeWindowStateVerified,false);
    assert.equal(proof.state.controls[0].label,'Preview');
    assert.doesNotMatch(JSON.stringify(proof),/SECRET/);
    assert.equal((await post(cookie,{id:request.id,clientId:request.clientId,
      focused:true,visible:true,available:true,state})).status,409,'no replay');
    other=await open(foreign);
    result=server.inspectBrowserUi();
    const focusedRequest=await event(reader),hiddenRequest=await event(other);
    const focusedState={...state,headings:[{tag:'h1',text:'Focused tab'}]};
    const hiddenState={...state,headings:[{tag:'h1',text:'Hidden tab'}]};
    assert.equal((await post(cookie,{id:focusedRequest.id,clientId:focusedRequest.clientId,
      focused:true,visible:true,available:true,state:focusedState})).status,200);
    assert.equal((await post(foreign,{id:hiddenRequest.id,clientId:hiddenRequest.clientId,
      focused:false,visible:false,available:true,state:hiddenState})).status,200);
    assert.equal((await result).state.headings[0].text,'Focused tab',
      'only the visible focused tab is selected');
    result=server.inspectBrowserUi();
    const first=await event(reader),second=await event(other);
    assert.equal((await post(cookie,{id:first.id,clientId:first.clientId,focused:true,
      visible:true,available:true,state})).status,200);
    assert.equal((await post(foreign,{id:second.id,clientId:second.clientId,focused:true,
      visible:true,available:true,state})).status,200);
    assert.deepEqual(await result,{available:false,
      reason:'forge_browser_inspection_multiple_authorized_tabs',physicalPixelsVerified:false},
    'two foreground sessions remain ambiguous');
    result=server.inspectBrowserUi();
    const backgroundOne=await event(reader),backgroundTwo=await event(other);
    assert.equal((await post(cookie,{id:backgroundOne.id,clientId:backgroundOne.clientId,
      focused:false,visible:true,available:true,state})).status,200);
    assert.equal((await post(foreign,{id:backgroundTwo.id,clientId:backgroundTwo.clientId,
      focused:false,visible:false,available:true,state})).status,200);
    assert.deepEqual(await result,{available:false,
      reason:'forge_browser_inspection_no_focused_authorized_tab',physicalPixelsVerified:false},
    'no hidden session is selected');
    await other.cancel();other=null;
  }finally{
    await other?.cancel();await reader?.cancel();await server.close();
    assert.deepEqual(await server.inspectBrowserUi(),{available:false,
      reason:'forge_browser_inspection_host_closed',physicalPixelsVerified:false});
  }
});

test('inspection revision includes the verified Canvas and rejects a stale process',async()=>{
  const projectId='project_fixture',taskId='task_fixture',processId='process_12345678-1234-1234-1234-123456789abc';
  let current={schema:'forge.live-preview/1',projectId,taskId,processId,verified:true,port:5175,origin:'http://127.0.0.1:5175'};
  const server=createHostBrowserServer({productRoot,assetsRoot:path.join(productRoot,'data','assets'),
    invoke:async()=>null,readLivePreview:async()=>current});
  const {origin}=await server.listen();
  let reader;
  try{
    const session=await fetch(origin+'/api/session',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:'{}'});
    const cookie=session.headers.get('set-cookie').split(';',1)[0];
    const stream=await fetch(origin+'/api/events',{headers:{Cookie:cookie}});
    reader=stream.body.getReader();await reader.read();
    const state={schema:'ordax.forge.app-ui-dom/1',title:'Forge',inputValuesIncluded:false,viewport:{width:1000,height:800},headings:[],controls:[],scrollable:[]};
    async function inspect(line){
      const result=server.inspectBrowserUi();
      const event=new TextDecoder().decode((await reader.read()).value);
      const request=JSON.parse(event.split('data: ')[1].split('\n')[0]);
      const canvas={projectId,taskId,processId,inspection:{schema:'forge.canvas.inspection/2',path:'/ba/salvador',viewport:{width:390,height:768},inputValuesIncluded:false,
        elements:[{path:'/ba/salvador',tag:'h1',source:'src/Page.tsx',line,rect:{x:0,y:0,width:120,height:30}}]}};
      const response=await fetch(origin+'/api/ui-inspection',{method:'POST',
        headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({
          id:request.id,clientId:request.clientId,focused:true,visible:true,available:true,state,canvas})});
      assert.equal(response.status,200);return result;
    }
    const first=await inspect(12),second=await inspect(13);
    assert.equal(first.canvas.elements[0].line,12);
    assert.equal(second.canvas.elements[0].line,13);
    assert.notEqual(first.revision,second.revision);
    assert.equal((await inspect(13)).revision,second.revision);
    current={...current,processId:'process_aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'};
    const stale=await inspect(13);
    assert.equal(stale.canvas,null);
    assert.notEqual(stale.revision,second.revision);
  }finally{await reader?.cancel();await server.close();}
});

