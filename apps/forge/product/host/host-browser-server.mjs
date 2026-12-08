import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import {isForgeCanvasRoute} from '../src/forge-canvas-route.mjs';
import {buildCanvasParentScript,normalizeCanvasInspection} from '../src/forge-canvas-selection.mjs';

const SESSION_COOKIE_AGE_SECONDS = 60 * 60 * 24 * 30;
const MAX_BROWSER_SESSIONS = 64;
const RECLAIM_IDLE_BROWSER_SESSION_MS = 60 * 60 * 1000; // Reclaim only under capacity pressure.
const MAX_REQUEST_BYTES = 4 * 1024 * 1024;
const STATIC_FILES = new Map([
  ['/',['desktop/ui.html','text/html; charset=utf-8']],
  ['/ui.html',['desktop/ui.html','text/html; charset=utf-8']],
  ['/ui.css',['desktop/ui.css','text/css; charset=utf-8']],
  ['/ui.js',['desktop/ui.js','text/javascript; charset=utf-8']],
  ['/forge-local-mcp-ui.js',['desktop/forge-local-mcp-ui.js','text/javascript; charset=utf-8']],
  ['/forge-workspace-ui.js',['desktop/forge-workspace-ui.js','text/javascript; charset=utf-8']],
  ['/forge-ide.css',['desktop/forge-ide.css','text/css; charset=utf-8']],
  ['/forge-ide-shell.js',['desktop/forge-ide-shell.js','text/javascript; charset=utf-8']],
  ['/ui-stage.mjs',['desktop/ui-stage.mjs','text/javascript; charset=utf-8']],
  ['/forge-shared-document-ui.mjs',['desktop/forge-shared-document-ui.mjs','text/javascript; charset=utf-8']],
['/forge-workbench-panels.mjs',['desktop/forge-workbench-panels.mjs','text/javascript; charset=utf-8']],
  ['/forge-pages-ui.mjs',['desktop/forge-pages-ui.mjs','text/javascript; charset=utf-8']],
  ['/forge-markdown-view.mjs',['desktop/forge-markdown-view.mjs','text/javascript; charset=utf-8']],
  ['/orchestrator-ui.mjs',['desktop/orchestrator-ui.mjs','text/javascript; charset=utf-8']],
  ['/host-browser-bridge.js',['desktop/host-browser-bridge.js','text/javascript; charset=utf-8']],
  // Forge Studio: the new project-first shell. Same bridge, same read tools.
  ['/studio',['desktop/studio.html','text/html; charset=utf-8']],
  ['/studio.html',['desktop/studio.html','text/html; charset=utf-8']],
  ['/studio.css',['desktop/studio.css','text/css; charset=utf-8']],
  ['/forge-shell-theme.css',['desktop/forge-shell-theme.css','text/css; charset=utf-8']],
  ['/studio.mjs',['desktop/studio.mjs','text/javascript; charset=utf-8']],
  ['/studio-model.mjs',['desktop/studio-model.mjs','text/javascript; charset=utf-8']],
  ['/studio-async.mjs',['desktop/studio-async.mjs','text/javascript; charset=utf-8']],
  ['/src/product-brand.mjs',['src/product-brand.mjs','text/javascript; charset=utf-8']],
  ['/src/static-html-preview.mjs',['src/static-html-preview.mjs','text/javascript; charset=utf-8']],
  ['/src/forge-app-ui-dom.mjs',['src/forge-app-ui-dom.mjs','text/javascript; charset=utf-8']],
  ['/src/forge-canvas-route.mjs',['src/forge-canvas-route.mjs','text/javascript; charset=utf-8']],
  ['/src/forge-canvas-selection.mjs',['src/forge-canvas-selection.mjs','text/javascript; charset=utf-8']],
  ['/src/provider-compose-availability.mjs',['src/provider-compose-availability.mjs','text/javascript; charset=utf-8']],
  ['/src/provider-login-action.mjs',['src/provider-login-action.mjs','text/javascript; charset=utf-8']],
  ['/src/task-navigation-status.mjs',['src/task-navigation-status.mjs','text/javascript; charset=utf-8']],
  ['/src/supervisor-role-presets.mjs',['src/supervisor-role-presets.mjs','text/javascript; charset=utf-8']]
]);

// Loopback presentation transport. Operations are routed to the canonical
// Store-backed handlers, shared by the Node host and Electron shell.
export const HOST_BROWSER_METHODS = Object.freeze({
  coordinatorChatStatus:['ordax:orchestrator:chat-status',()=>[]],
  orchestratorInvoke:['ordax:orchestrator:invoke',a=>[{operation:a[0],input:a[1]??{}}]],
  forgeUserNoteCreate:['ordax:forge:user-note:create',a=>[a[0]]],
  orchestratorMcp:['ordax:orchestrator:mcp',a=>[a[0]]],
  supervisorStatus:['ordax:supervisor:status',()=>[]],
  setTaskSupervisorRole:['ordax:tasks:supervisor-role:set',a=>[{taskId:a[0],role:a[1]}]],
  supervisorRecoverable:['ordax:supervisor:recoverable',a=>[a[0]]],
  supervisorInspect:['ordax:supervisor:inspect',a=>[a[0]]],
  workspace:['ordax:workspace:get',()=>[]],
  setWorkspaceNavigation:['ordax:workspace:navigation:set',a=>[a[0]]],
  listTasks:['ordax:tasks:list',()=>[]],
  createTask:['ordax:tasks:create',a=>[a[0]]],
  getTask:['ordax:tasks:get',a=>[a[0]]],
  getTaskDraft:['ordax:tasks:draft:get',a=>[a[0]]],
  openTask:['ordax:tasks:open',a=>[a[0]]],
  inspectLinkedThread:['ordax:tasks:inspect-linked-thread',a=>[a[0]]],
  loadMessagePage:['ordax:tasks:messages:page',a=>[{taskId:a[0],before:a[1]??null}]],
  renameTask:['ordax:tasks:rename',a=>[{taskId:a[0],title:a[1]}]],
  setDraft:['ordax:tasks:draft:set',a=>[{taskId:a[0],content:a[1],revision:a[2]}]],
  resumeCapsule:['ordax:tasks:resume-capsule',a=>[a[0]]],
  rotateConversation:['ordax:tasks:rotate-conversation',a=>[a[0]]],
  upsertProjectMemory:['ordax:tasks:memory:upsert',a=>[{taskId:a[0],item:a[1]}]],
  archiveProjectMemory:['ordax:tasks:memory:archive',a=>[{taskId:a[0],memoryId:a[1]}]],
  scanMemoryCandidates:['ordax:tasks:memory:candidates:scan',a=>[a[0]]],
  reviewMemoryCandidate:['ordax:tasks:memory:candidates:review',a=>[{taskId:a[0],candidateId:a[1],action:a[2],changes:a[3]}]],
  labProfileProof:['ordax:lab:profile-proof',()=>[]],
  labBuildProof:['ordax:lab:build-proof',()=>[]],
  providerStatus:['ordax:provider:status',()=>[]],
  providerDiagnostic:['ordax:provider:diagnostic',()=>[]],
  getObserverMode:['ordax:provider:observer-mode:get',()=>[]],
  setObserverMode:['ordax:provider:observer-mode:set',a=>[a[0]]],
  login:['ordax:provider:login',()=>[]],
  home:['ordax:provider:home',()=>[]],
  reload:['ordax:provider:reload',()=>[]],
  setChatVisible:['ordax:chat:visible',a=>[a[0]]]
});

const EVENT_NAMES=new Set(['orchestrator-changed','run-started','task-stage','task-stream','task-provider-navigation','task-reconciled','confirm']);
const MIME=new Map([['.css','text/css; charset=utf-8'],['.gif','image/gif'],['.jpeg','image/jpeg'],['.jpg','image/jpeg'],['.png','image/png'],['.svg','image/svg+xml'],['.webp','image/webp'],['.avif','image/avif']]);

function json(res,status,value,headers={}) {
  const body=Buffer.from(JSON.stringify(value));
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Content-Length':body.length,
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...headers});
  res.end(body);
}
function cookieValue(header,name) {
  for(const part of String(header||'').split(';')) {
    const [key,...value]=part.trim().split('=');
    if(key===name)return value.join('=');
  }
  return '';
}
async function readJson(req) {
  let length=0;const chunks=[];
  for await(const chunk of req) {
    length+=chunk.length;
    if(length>MAX_REQUEST_BYTES)throw Object.assign(new Error('request_too_large'),{statusCode:413});
    chunks.push(chunk);
  }
  if(!length)return {};
  try {const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}
  catch {throw Object.assign(new Error('invalid_json'),{statusCode:400});}
}
function safeErrorCode(error) {
  const code=String(error?.code||error?.message||'');
  return /^[a-z][a-z0-9_]{1,80}$/i.test(code)?code:'request_failed';
}
function sanitizeResult(value) {
  if(Array.isArray(value))return value.map(sanitizeResult);
  if(!value||typeof value!=='object')return value;
  const result={};
  for(const [key,item] of Object.entries(value)) {
    if(/^(?:local_path|absolute_path|api_key|apiKey|secret|authorization|credential)$/i.test(key))continue;
    result[key]=sanitizeResult(item);
  }
  if(typeof result.url==='string'&&result.url.startsWith('ordax-asset://local/')) {
    try {result.url=`/assets/${encodeURIComponent(decodeURIComponent(result.url.slice('ordax-asset://local/'.length)))}`;}
    catch {delete result.url;}
  }
  return result;
}

// Bounded shell metadata only; never forward arbitrary renderer JSON.
function projectBrowserInspection(state){
  if(state?.schema!=='ordax.forge.app-ui-dom/1'||state.inputValuesIncluded!==false||
     !Array.isArray(state.headings)||state.headings.length>24||
     !Array.isArray(state.controls)||state.controls.length>120||
     !Array.isArray(state.scrollable)||state.scrollable.length>24)return null;
  const str=value=>typeof value==='string'?value.slice(0,120):'';
  const num=value=>Number.isSafeInteger(value)&&Math.abs(value)<=10_000_000?value:0;
  const rect=value=>({x:num(value?.x),y:num(value?.y),width:num(value?.width),height:num(value?.height)});
  return {schema:state.schema,title:str(state.title),source:'forge_browser_renderer_reported',
    viewport:{width:num(state.viewport?.width),height:num(state.viewport?.height)},
    headings:state.headings.map(x=>({tag:str(x?.tag),text:str(x?.text)})),
    controls:state.controls.map(x=>({index:num(x?.index),id:str(x?.id),tag:str(x?.tag),
      type:str(x?.type),label:str(x?.label),editable:x?.editable===true,
      disabled:x?.disabled===true,readOnly:x?.readOnly===true,obscured:x?.obscured===true,
      interactable:x?.interactable===true,pressed:x?.pressed===true,
      selected:x?.selected===true,expanded:x?.expanded===true,rect:rect(x?.rect)})),
    scrollable:state.scrollable.map(x=>({index:num(x?.index),id:str(x?.id),label:str(x?.label),
      top:num(x?.top),height:num(x?.height),totalHeight:num(x?.totalHeight)})),
    truncated:state.truncated===true,inputValuesIncluded:false};
}

export function createHostBrowserServer({productRoot,assetsRoot,invoke,readAsset,
  readLivePreview=async projectId=>({schema:'forge.live-preview/1',projectId,verified:false}),
  onShutdown=()=>{},clock=Date.now,presentationName=null}) {
  // Edition branding is presentation-only. The canonical manifest provides
  // the label; neither OAuth, profile ownership nor MCP grants come from it.
  if(presentationName!==null&&(typeof presentationName!=='string'||
     presentationName.length<3||presentationName.length>70||
     presentationName.trim()!==presentationName))
    throw Error('forge_host_presentation_name_invalid');
  if(typeof invoke!=='function')throw new TypeError('host_browser_invoke_required');
  const root=path.resolve(productRoot);
  const sessions=new Map();
  const streams=new Set();
  const confirmations=new Map();
  let inspection=null;
  function finishInspection(value){
    const current=inspection;if(!current)return;
    inspection=null;clearTimeout(current.timer);current.resolve(value);
  }
  const inspectionUnavailable=reason=>({available:false,reason,physicalPixelsVerified:false});
  async function completeBrowserUiInspection(current){
    if(inspection!==current||current.completing||current.responses.size!==current.clients.size)return;
    current.completing=true;
    const focused=[...current.responses.values()].filter(response=>response.focused&&response.visible);
    if(focused.length!==1){
      finishInspection(inspectionUnavailable(focused.length>1
        ?'forge_browser_inspection_multiple_authorized_tabs'
        :'forge_browser_inspection_no_focused_authorized_tab'));
      return;
    }
    const selected=focused[0];
    if(!selected.available||!selected.state){finishInspection(null);return;}
    let canvas=null;
    if(selected.canvas?.projectId&&selected.canvas?.processId){
      const candidate=normalizeCanvasInspection(selected.canvas.inspection);
      if(candidate){
        let proof;try{proof=await readLivePreview(selected.canvas.projectId);}catch{}
        if(inspection!==current)return;
        if(proof?.verified===true&&proof.projectId===selected.canvas.projectId&&
           proof.processId===selected.canvas.processId&&proof.taskId===selected.canvas.taskId)
          canvas={projectId:proof.projectId,taskId:proof.taskId,processId:proof.processId,
            source:'forge_dev_renderer_reported',...candidate};
      }
    }
    finishInspection({schema:'ordax.forge.app-ui-inspection/1',
      source:'forge_browser_renderer_reported',
      revision:createHash('sha256').update(JSON.stringify({state:selected.state,canvas})).digest('hex'),
      state:selected.state,canvas,requiresForeground:true,overlayViewsIncluded:false,
      nativeWindowStateVerified:false,physicalPixelsVerified:false});
  }
  let origin=null,closed=false;
  const sessionCookie=session=>`ordax_host_session=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_COOKIE_AGE_SECONDS}`;
  function authenticated(req) {
    const token=cookieValue(req.headers.cookie,'ordax_host_session');
    const lastSeen=sessions.get(token);
    if(!lastSeen||clock()-lastSeen>SESSION_COOKIE_AGE_SECONDS*1000){sessions.delete(token);return null;}
    sessions.set(token,clock());
    return token;
  }
  const server=http.createServer(async(req,res)=>{
    const expectedHost=origin?.slice('http://'.length);
    if(!origin||req.headers.host!==expectedHost)return json(res,421,{error:'host_rejected'});
    let url;
    try {url=new URL(req.url||'/',origin);}catch{return json(res,400,{error:'invalid_url'});}
    const writes=new Set(['POST','PUT','PATCH','DELETE']);
    if(writes.has(req.method||'')&&(req.headers.origin!==origin||req.headers['content-type']?.split(';')[0]!=='application/json'))
      return json(res,403,{error:'origin_rejected'});

    if(req.method==='GET'&&STATIC_FILES.has(url.pathname)) {
      const relative=STATIC_FILES.get(url.pathname)[0];
      try {
        const file=path.resolve(root,relative);
        if(!file.startsWith(root+path.sep))return json(res,404,{error:'not_found'});
        let body=await fs.readFile(file);
        // Reuse the canonical product-brand source. The Host may override only
        // its presentation label, without forking the shared Forge UI.
        if(['/','/ui.html','/studio','/studio.html'].includes(url.pathname)&&presentationName!==null){
          const current=body.toString('utf8');
          const original='<title>OrdaX Forge</title>';
          if(!current.includes(original))
            throw Error('forge_host_html_title_contract_changed');
          const title=presentationName.replaceAll('&','&amp;')
            .replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
          body=Buffer.from(current.replace(original,'<title>'+title+'</title>'),'utf8');
        }        if(url.pathname==='/src/product-brand.mjs'&&presentationName!==null){
          const current=body.toString('utf8');
          const original="export const PRODUCT_NAME = 'OrdaX Forge';";
          if(!current.includes(original))
            throw Error('forge_host_product_brand_contract_changed');
          body=Buffer.from(current.replace(original,
            'export const PRODUCT_NAME = '+JSON.stringify(presentationName)+';'),'utf8');
        }
        res.writeHead(200,{'Content-Type':STATIC_FILES.get(url.pathname)[1],'Content-Length':body.length,'Cache-Control':'no-store',
          'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
          'Content-Security-Policy':"default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data:; font-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"});
        return res.end(body);
      }catch{return json(res,404,{error:'not_found'});}
    }

    if(req.method==='POST'&&url.pathname==='/api/session') {
      let body;try{body=await readJson(req);}catch(error){return json(res,error.statusCode||400,{error:safeErrorCode(error)});}
      if(Object.keys(body).length)return json(res,400,{error:'unexpected_session_payload'});
      const existing=authenticated(req);
      if(existing)return json(res,200,{ok:true},{'Set-Cookie':sessionCookie(existing)});
      // The browser creates its local session through same-origin JSON. Every
      // write requires the exact loopback Origin and JSON content type, so a
      // lost first Set-Cookie response can be retried without broadening CORS.
      if(sessions.size>=MAX_BROWSER_SESSIONS){
        // Lost browser tabs have no close handshake. Recover their slots without
        // invalidating recently active sessions or shortening their cookie life.
        for(const [token,lastSeen] of sessions)
          if(clock()-lastSeen>RECLAIM_IDLE_BROWSER_SESSION_MS&&
            ![...streams].some(client=>client.session===token&&!client.res.destroyed))
            sessions.delete(token);
      }
      if(sessions.size>=MAX_BROWSER_SESSIONS)return json(res,429,{error:'host_session_limit'});
      const session=randomBytes(32).toString('base64url');sessions.set(session,clock());
      return json(res,200,{ok:true},{'Set-Cookie':sessionCookie(session)});
    }

    const session=authenticated(req);
    if(!session)return json(res,401,{error:'host_session_required'});

    // The local UI observes only an Owner-declared and freshly verified process.
    // Credentialless framing is mandatory: ports alone do not isolate cookies.
    if(req.method==='GET'&&['/api/live-preview','/preview/live'].includes(url.pathname)){
      if(req.headers['sec-fetch-site']&&!['same-origin','none'].includes(req.headers['sec-fetch-site']))
        return json(res,403,{error:'origin_rejected'});
      const projectId=url.searchParams.get('projectId');
      if(!/^project_[A-Za-z0-9-]{1,100}$/.test(projectId||''))return json(res,400,{error:'preview_scope_invalid'});
      let proof;
      try{proof=await readLivePreview(projectId);}catch{}
      const valid=proof?.schema==='forge.live-preview/1'&&proof.projectId===projectId&&proof.verified===true&&
        /^process_[a-f0-9-]{36}$/.test(proof.processId||'')&&Number.isSafeInteger(proof.port)&&proof.port>=1024&&proof.port<=65535&&
        proof.origin==='http://127.0.0.1:'+proof.port&&proof.origin!==origin;
      if(url.pathname==='/api/live-preview'){
        const reason=proof?.projectId===projectId&&proof.schema==='forge.live-preview/1'&&proof.verified===false&&
          ['forge_preview_no_live_process','forge_preview_multiple_live_processes','forge_preview_process_not_live',
           'forge_preview_listener_not_owned','forge_preview_listener_unavailable','forge_preview_process_scope_changed',
           'forge_preview_verification_failed','forge_preview_scope_unavailable'].includes(proof.reason)
          ?proof.reason:'forge_preview_verification_failed';
        return json(res,200,valid?{schema:proof.schema,projectId,verified:true,processId:proof.processId,port:proof.port}:
          {schema:'forge.live-preview/1',projectId,verified:false,reason});
      }
      if(!valid||url.searchParams.get('processId')!==proof.processId)return json(res,404,{error:'preview_process_unverified'});
      const previewPath=url.searchParams.get('path')??'/';
      if(url.searchParams.getAll('path').length>1||!isForgeCanvasRoute(previewPath))return json(res,400,{error:'forge_canvas_route_invalid'});
      const target=previewPath==='/'?proof.origin:proof.origin+previewPath;
      const nonce=randomBytes(18).toString('base64url');
      const html='<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Preview isolado</title><style>html,body,iframe{width:100%;height:100%;margin:0;border:0}body{font:12px system-ui;display:flex;flex-direction:column;overflow:hidden;background:#172e28}.fallback{margin:auto;max-width:420px;padding:24px;color:#e6e8eb;font:14px/1.5 system-ui;text-align:center}.fallback code{color:#b6f23a}iframe{flex:1;min-height:0;max-width:100%;align-self:center}.canvas-toolbar{display:flex;align-items:center;gap:6px;padding:6px;flex-wrap:wrap;background:#e8eee9;color:#203b30}.canvas-toolbar span{overflow-wrap:anywhere;flex:1;min-width:100px}.canvas-toolbar button,.canvas-toolbar select{font:inherit;cursor:pointer;border:1px solid #a6bbb0;border-radius:5px;background:#fff;color:#203b30;padding:5px 8px}</style><body><p class="fallback">Preview indisponível neste navegador: ele precisa de iframes <code>credentialless</code> (Chrome ou Edge atuais).</p><script nonce="'+nonce+'">if("credentialless" in HTMLIFrameElement.prototype){const f=document.createElement("iframe");f.credentialless=true;f.setAttribute("sandbox","allow-scripts allow-same-origin");f.referrerPolicy="no-referrer";f.title="Projeto em execução";f.src='+JSON.stringify(target) +';document.body.replaceChildren(f);'+buildCanvasParentScript({projectId,processId:proof.processId,taskId:/^task_[A-Za-z0-9-]{1,100}$/.test(proof.taskId||'')?proof.taskId:null,productOrigin:proof.origin})+'}</script></body></html>';
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; frame-src "+proof.origin+"; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"});
      return res.end(html);
    }

    // Model-provider OAuth callbacks were removed. The Forge MCP account
    // uses its separate native PKCE flow, never this Host endpoint.
    if(req.method==='GET'&&url.pathname==='/auth/callback')
      return json(res,410,{error:'model_provider_oauth_removed'});

    if(req.method==='GET'&&url.pathname==='/api/events') {
      res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','Connection':'keep-alive',
        'X-Accel-Buffering':'no','X-Content-Type-Options':'nosniff'});
      res.write('retry: 2000\n\n');
      const client={id:randomUUID(),session,res};streams.add(client);
      const heartbeat=setInterval(()=>{if(!res.destroyed)res.write(': keepalive\n\n');},15000);
      res.on('close',()=>{clearInterval(heartbeat);streams.delete(client);if(inspection?.clients.has(client.id))finishInspection(null);});
      return;
    }

    if(req.method==='POST'&&url.pathname==='/api/ui-inspection') {
      let body;try{body=await readJson(req);}catch(error){return json(res,error.statusCode||400,{error:safeErrorCode(error)});}
      const pending=inspection;
      const client=pending?.clients.get(String(body.clientId||''));
      if(!pending||pending.id!==body.id||!client||client.session!==session||
         pending.responses.has(client.id)||!streams.has(client))
        return json(res,409,{error:'host_ui_inspection_not_pending'});
      if(typeof body.focused!=='boolean'||typeof body.visible!=='boolean')
        return json(res,400,{error:'host_ui_inspection_focus_required'});
      if(body.available!==true){
        pending.responses.set(client.id,{available:false,focused:body.focused,visible:body.visible});
        if(pending.responses.size===pending.clients.size)void completeBrowserUiInspection(pending);
        return json(res,200,{received:true});
      }
      const state=projectBrowserInspection(body.state);
      if(!state)return json(res,400,{error:'host_ui_inspection_invalid'});
      pending.responses.set(client.id,{available:true,focused:body.focused,visible:body.visible,
        state,canvas:body.canvas});
      if(pending.responses.size===pending.clients.size)void completeBrowserUiInspection(pending);
      return json(res,200,{received:true});
    }

    if(req.method==='POST'&&url.pathname==='/api/confirmation') {
      let body;try{body=await readJson(req);}catch(error){return json(res,error.statusCode||400,{error:safeErrorCode(error)});}
      const pending=confirmations.get(String(body.id||''));
      if(!pending||pending.session!==session||typeof body.approved!=='boolean')return json(res,409,{error:'confirmation_not_pending'});
      confirmations.delete(String(body.id));pending.resolve(body.approved);return json(res,200,{resolved:true});
    }

    if(req.method==='POST'&&url.pathname==='/api/shutdown') {
      json(res,202,{stopping:true});setImmediate(()=>onShutdown());return;
    }

    if(req.method==='POST'&&url.pathname==='/api/invoke') {
      let body;try{body=await readJson(req);}catch(error){return json(res,error.statusCode||400,{error:safeErrorCode(error)});}
      const method=String(body.method||''),definition=HOST_BROWSER_METHODS[method];
      if(!definition||!Array.isArray(body.args))return json(res,404,{error:'method_not_available'});
      try {
        const args=definition[1](body.args);
        if(!Array.isArray(args))return json(res,400,{error:'invalid_arguments'});
        return json(res,200,sanitizeResult(await invoke(method,definition[0],args,{session})));
      }catch(error){return json(res,400,{error:safeErrorCode(error)});}
    }

    if(req.method==='GET'&&url.pathname.startsWith('/assets/')) {
      try {
        const id=decodeURIComponent(url.pathname.slice('/assets/'.length));
        const asset=typeof readAsset==='function'?await readAsset(id,{session}):null;
        if(!asset?.local_path||asset.kind!=='image'||
           !['image/png','image/jpeg','image/webp','image/gif','image/avif'].includes(asset.mime_type))
          return json(res,404,{error:'not_found'});
        const safeRoot=await fs.realpath(path.resolve(assetsRoot));
        const resolved=await fs.realpath(path.resolve(asset.local_path));
        if(!resolved.startsWith(safeRoot+path.sep))return json(res,404,{error:'not_found'});
        const body=await fs.readFile(resolved);
        res.writeHead(200,{'Content-Type':MIME.get(path.extname(resolved).toLowerCase())||'application/octet-stream',
          'Content-Length':body.length,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
        return res.end(body);
      }catch{return json(res,404,{error:'not_found'});}
    }
    return json(res,404,{error:'not_found'});
  });

  return {
    async inspectBrowserUi(){
      const active=[...streams].filter(client=>sessions.has(client.session)&&!client.res.destroyed);
      if(closed)return inspectionUnavailable('forge_browser_inspection_host_closed');
      if(active.length===0)return inspectionUnavailable('forge_browser_inspection_requires_one_authorized_tab');
      if(inspection)return inspectionUnavailable('forge_browser_inspection_already_in_progress');
      const clients=new Map(active.map(client=>[client.id,client])),id=randomUUID();
      return new Promise(resolve=>{
        const timer=setTimeout(()=>finishInspection(null),5000);
        inspection={clients,responses:new Map(),id,timer,resolve,completing:false};
        for(const client of active)
          if(!client.res.destroyed)
            client.res.write('event: ui-inspection\ndata: '+JSON.stringify({id,clientId:client.id})+'\n\n');
      });
    },
    async listen(preferredPort=0) {
      if(origin)throw new Error('host_browser_already_listening');
      if(!Number.isInteger(preferredPort)||preferredPort<0||preferredPort>65535)
        throw Error('host_browser_port_invalid');
      const listenOn=port=>new Promise((resolve,reject)=>{
        const onError=error=>{server.removeListener('listening',onListening);reject(error);};
        const onListening=()=>{server.removeListener('error',onError);resolve();};
        server.once('error',onError);
        server.once('listening',onListening);
        server.listen(port,'127.0.0.1');
      });
      let usedFallback=false;
      try{await listenOn(preferredPort);}
      catch(error){
        if(preferredPort===0||error?.code!=='EADDRINUSE')throw error;
        usedFallback=true;
        await listenOn(0);
      }
      const port=server.address().port;
      origin=`http://127.0.0.1:${port}`;
      return {origin,url:origin+'/',port,preferredPort,usedFallback};
    },
    getAuthorizationRedirectUri() {
      if(!origin)throw new Error('host_browser_not_listening');
      return `${origin}/auth/callback`;
    },
    // Current HTTP listener facts for forge_host_health. Null before
    // listen(); the Host never reports a port it is not listening on.
    listeningInfo() {
      if(!origin)return null;
      return {origin,url:origin+'/',port:Number(origin.split(':').pop())};
    },
    publish(name,payload) {
      if(!EVENT_NAMES.has(name))return;
      const frame=`event: ${name}\ndata: ${JSON.stringify(sanitizeResult(payload))}\n\n`;
      for(const client of streams)
        if(!client.res.destroyed&&sessions.has(client.session))client.res.write(frame);
    },
    confirm({title,message,detail,approveLabel='Confirmar',cancelLabel='Cancelar'},{timeoutMs=120000}={}) {
      if(closed||streams.size===0)return Promise.resolve(false);
      const active=[...streams].filter(client=>sessions.has(client.session)&&!client.res.destroyed).at(-1);
      if(!active)return Promise.resolve(false);
      const id=randomUUID();
      return new Promise(resolve=>{
        const timer=setTimeout(()=>{confirmations.delete(id);resolve(false);},timeoutMs);
        confirmations.set(id,{session:active.session,resolve:value=>{clearTimeout(timer);resolve(value);}});
        const payload={id,title:String(title||''),message:String(message||''),detail:String(detail||''),approveLabel:String(approveLabel),cancelLabel:String(cancelLabel)};
        active.res.write(`event: confirm\ndata: ${JSON.stringify(sanitizeResult(payload))}\n\n`);
      });
    },
    async close() {
      closed=true;finishInspection(null);
      for(const pending of confirmations.values())pending.resolve(false);
      confirmations.clear();
      for(const client of streams)client.res.end();streams.clear();sessions.clear();
      if(server.listening)await new Promise(resolve=>server.close(resolve));
    }
  };
}

