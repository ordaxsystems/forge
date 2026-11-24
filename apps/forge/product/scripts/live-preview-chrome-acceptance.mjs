// Physical Chrome acceptance of the Host preview's credential isolation.
// No operational profile, product checkout, or external service is used.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {createHostBrowserServer} from '../host/host-browser-server.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const chrome=process.argv[2];
if(!chrome)throw Error('Chrome executable required');
const profile=await fs.mkdtemp(path.join(os.tmpdir(),'forge-preview-chrome-'));
const projectId='project_preview-fixture',processId='process_12345678-1234-1234-1234-123456789abc';
let probe=null,childCookie=null,chromeProcess,socket,host;
const wait=async(fn,ms=15000)=>{const end=Date.now()+ms;while(Date.now()<end){try{const v=await fn();if(v)return v;}catch{}await delay(150);}throw Error('physical_preview_timeout');};
const product=http.createServer(async(req,res)=>{
  if(req.url==='/probe'&&req.method==='POST'){let body='';for await(const c of req)body+=c;probe=JSON.parse(body);res.end('ok');return;}
  childCookie=req.headers.cookie??'';
  res.setHeader('Content-Type','text/html');
  res.end('<!doctype html><title>Preview fixture</title><p>REAL PREVIEW</p><script>let parentReadable=false;try{parentReadable=!!parent.document.body}catch{};fetch("/probe",{method:"POST",body:JSON.stringify({cookie:document.cookie,parentReadable,rendered:document.body.innerText.includes("REAL PREVIEW")})})</script>');
});
try{
  await new Promise(resolve=>product.listen(0,'127.0.0.1',resolve));
  const port=product.address().port,originProduct='http://127.0.0.1:'+port;
  host=createHostBrowserServer({productRoot:root,assetsRoot:path.join(root,'data','assets'),invoke:async()=>({}),readLivePreview:async id=>({schema:'forge.live-preview/1',projectId:id,verified:id===projectId,processId,port,origin:originProduct})});
  const {origin}=await host.listen();
  chromeProcess=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore',windowsHide:true});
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
  await evaluate('(()=>{const f=document.createElement("iframe");f.sandbox="allow-scripts allow-same-origin";f.src='+JSON.stringify('/preview/live?projectId='+projectId+'&processId='+processId)+';document.body.append(f);return true})()');
  await wait(()=>probe);
  assert.equal(probe.rendered,true);
  assert.equal(probe.parentReadable,false);
  assert.equal(probe.cookie,'');
  assert.equal(childCookie,'');
  console.log('PHYSICAL_CHROME_PREVIEW=PASS: rendered, no Host cookie, no parent DOM access');
}finally{
  socket?.close();chromeProcess?.kill();await host?.close();await new Promise(resolve=>product.close(resolve));await delay(500);await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:250}).catch(()=>{});
}
