#!/usr/bin/env node
// forge-pen: the Owner's local agent works THROUGH the Forge. Every command,
// read, edit and note goes to the running Forge Host's Owner-local MCP (same
// tools, claims, CAS and receipts the GPT gateway uses) and is shown live in
// "Trabalho ao vivo". Nothing here touches the repository directly.
//
//   node scripts/forge-pen.mjs [--edition acheguese] <command> [...]
//     status                      Forge status + live tool catalog
//     tools                       list tool names
//     claim [label]               acquire/renew the Task claim (stored locally)
//     release                     release the claim
//     note <kind> <text>          work_progress (progress|checkpoint|blocked|result)
//     git-status | git-diff [path] | git-log
//     ls [dir] | read <path>
//     write <path> <localFile>    open → replace whole draft → save (CAS)
//     edits <path> <jsonFile>     targeted [{old,new}] edits, each unique (CAS)
//     run [--timeout ms] [--cwd dir] -- <argv...>   run and stream logs
//     call <tool> <jsonArgs>      raw tools/call
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';

const argv=process.argv.slice(2);
let edition='acheguese';
if(argv[0]==='--edition'){edition=argv[1];argv.splice(0,2);}
const localAppData=process.env.LOCALAPPDATA;
if(!localAppData)throw Error('forge_pen_localappdata_required');
const manifest=JSON.parse(fs.readFileSync(path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')),
  '../../../../editions',edition,'edition.json'),'utf8'));
const editionRoot=path.join(localAppData,'OrdaX','Forge','editions',manifest.profile.key);
const connectionFile=path.join(editionRoot,'owner-local-mcp.json');
const claimFile=path.join(editionRoot,'owner-local-claim.json');
const repository=manifest.primaryRepository;

function connection(){
  let value;
  try{value=JSON.parse(fs.readFileSync(connectionFile,'utf8'));}
  catch{throw Error('forge_pen_host_not_running: open the Forge (Owner launcher) first');}
  try{process.kill(value.pid,0);}catch{throw Error('forge_pen_host_not_running');}
  return value;
}
let session=null,seq=0;
async function rpc(method,params){
  const conn=connection();
  const headers={'Content-Type':'application/json','Authorization':'Bearer '+conn.token};
  if(session)headers['Mcp-Session-Id']=session;
  const res=await fetch(conn.endpoint,{method:'POST',headers,
    body:JSON.stringify({jsonrpc:'2.0',id:++seq,method,params})});
  const sid=res.headers.get('mcp-session-id');
  if(sid)session=sid;
  const body=await res.json().catch(()=>null);
  if(!res.ok)throw Error((body?.error??'forge_pen_http_'+res.status));
  if(body?.error)throw Error(body.error.message??'forge_pen_rpc_error');
  return body.result;
}
async function open(){
  await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},
    clientInfo:{name:'forge-pen',version:'1'}});
  const conn=connection();
  await fetch(conn.endpoint,{method:'POST',headers:{'Content-Type':'application/json',
    'Authorization':'Bearer '+conn.token,'Mcp-Session-Id':session},
    body:JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})});
}
async function call(name,args,{renewed=false}={}){
  try{return await callOnce(name,args);}
  catch(error){
    // A lapsed lease is renewed once and the same read/start is retried with
    // the fresh claim. Effects that may have happened are never replayed.
    if(renewed||!args?.claimToken||name==='forge_work_claim'||
       !/claim_(renew_required|expired|not_owned)/.test(String(error?.message)))throw error;
    const c=await claim();
    const next={...args,claimToken:c.claimToken};
    if('claimGeneration' in next)next.claimGeneration=c.generation;
    if('generation' in next)next.generation=c.generation;
    return call(name,next,{renewed:true});
  }
}
async function callOnce(name,args){
  const result=await rpc('tools/call',{name,arguments:args});
  const data=result?.structuredContent??(()=>{try{return JSON.parse(result?.content?.[0]?.text)}catch{return result?.content?.[0]?.text}})();
  if(result?.isError)throw Object.assign(Error(typeof data==='string'?data:JSON.stringify(data)),{data});
  return data;
}
async function project(){
  const listed=await call('forge_projects_list',{});
  const list=listed?.projects??listed?.result?.projects??[];
  const id=list[0]?.id??list[0]?.projectId;
  if(!id)throw Error('forge_pen_project_unavailable');
  return id;
}
async function workTask(projectId){
  const listed=await call('forge_work_list',{projectId});
  const works=listed?.works??listed?.result?.works??[];
  const ready=works.find(w=>w.status==='ready'||w.localStatus==='ready')??works[0];
  const id=ready?.taskId??ready?.id;
  if(!id)throw Error('forge_pen_work_task_unavailable');
  return id;
}
function savedClaim(){try{return JSON.parse(fs.readFileSync(claimFile,'utf8'));}catch{return null}}
async function claim(label='Claude · Owner local'){
  const projectId=await project();
  const prior=savedClaim();
  const taskId=prior?.taskId??await workTask(projectId);
  const args={requestId:'pen_'+randomUUID(),projectId,taskId,
    action:prior?.claimToken?'renew':'acquire',chatLabel:label};
  if(prior?.claimToken){args.claimToken=prior.claimToken;args.generation=prior.generation;}
  let out;
  try{out=await call('forge_work_claim',args);}
  catch(error){
    if(!prior)throw error;
    fs.rmSync(claimFile,{force:true});
    out=await call('forge_work_claim',{requestId:'pen_'+randomUUID(),projectId,taskId,action:'acquire',chatLabel:label});
  }
  const c=out?.result?.claim??out?.claim??out?.result;
  // A renewal keeps the same token (and usually the generation); the reply
  // need not repeat them.
  const status=out?.result?.status??out?.status;
  const renewedSame=status==='renewed'&&prior?.claimToken;
  const token=c?.claimToken??out?.result?.claimToken??(renewedSame?prior.claimToken:undefined);
  const generation=c?.generation??out?.result?.generation??(renewedSame?prior.generation:undefined);
  if(!token||!generation)throw Error('forge_pen_claim_not_acquired: '+JSON.stringify(out?.result?.status??out?.status));
  const value={projectId,taskId,claimToken:token,generation};
  fs.writeFileSync(claimFile,JSON.stringify(value),{mode:0o600});
  return value;
}
async function scoped(){
  const c=savedClaim()??await claim();
  return {projectId:c.projectId,taskId:c.taskId,claimToken:c.claimToken,claimGeneration:c.generation,repository};
}
const print=value=>process.stdout.write((typeof value==='string'?value:JSON.stringify(value,null,2))+'\n');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

async function run(rest){
  let timeoutMs=1_800_000,cwd='';
  while(rest[0]&&rest[0]!=='--'){
    const flag=rest.shift();
    if(flag==='--timeout')timeoutMs=Number(rest.shift());
    else if(flag==='--cwd')cwd=rest.shift();
    else throw Error('forge_pen_run_flag_unknown: '+flag);
  }
  if(rest[0]==='--')rest.shift();
  if(!rest.length)throw Error('forge_pen_run_argv_required');
  // .cmd/.bat are refused by the Process port: route npm/npx through node.
  const npmCli=path.join(path.dirname(process.execPath),'node_modules','npm','bin');
  if(/^npm(\.cmd)?$/i.test(rest[0]))rest=[process.execPath,path.join(npmCli,'npm-cli.js'),...rest.slice(1)];
  else if(/^npx(\.cmd)?$/i.test(rest[0]))rest=[process.execPath,path.join(npmCli,'npx-cli.js'),...rest.slice(1)];
  else if(/^node(\.exe)?$/i.test(rest[0]))rest=[process.execPath,...rest.slice(1)];
  const base=await scoped();
  const status=await call('forge_repository_git_status',base);
  const head=status?.result?.gitHeadSha??status?.gitHeadSha;
  if(!/^[a-f0-9]{40}$/.test(head||''))throw Error('forge_pen_head_unavailable');
  const started=await call('forge_repository_process_start',{...base,requestId:'pen_'+randomUUID(),
    expectedHeadSha:head,argv:rest,timeoutMs,...(cwd?{workingDirectory:cwd}:{})});
  const processId=started?.result?.processId??started?.processId;
  if(!processId){print(started);throw Error('forge_pen_process_not_started');}
  process.stderr.write('[forge] processo '+processId+' iniciado pelo Forge\n');
  // The Git-origin catalog check can fail transiently while the machine is
  // loaded. Never abandon a running process over a failed poll: retry, and
  // only give up after many consecutive failures.
  let state='running',info=null,pollFailures=0;
  while(state==='running'||state==='starting'){
    await sleep(2000);
    try{
      info=await call('forge_repository_process_status',{...base,processId});
      pollFailures=0;
    }catch(error){
      if(++pollFailures>30)throw error;
      process.stderr.write('[forge] status indisponível ('+pollFailures+'): '+
        String(error?.message??error).slice(0,120)+'\n');
      continue;
    }
    state=info?.result?.state??info?.state??'unknown';
  }
  const logs=await call('forge_repository_process_logs',{...base,processId});
  const r=logs?.result??logs;
  print(r?.stdout??r?.output??r?.logs??r);
  if(r?.stderr)process.stderr.write(String(r.stderr)+'\n');
  const exit=info?.result?.exitCode??info?.exitCode;
  process.stderr.write('[forge] estado='+state+' exit='+exit+'\n');
  process.exitCode=Number.isInteger(exit)?exit:(state==='succeeded'||state==='exited'?0:1);
}

// Targeted edits through the Forge: each {old,new} must match exactly once,
// so a one-character change is applied with real offsets and CAS, never by
// rewriting the whole file.
async function edits(file,editsFile){
  const list=JSON.parse(fs.readFileSync(editsFile,'utf8'));
  if(!Array.isArray(list)||!list.length)throw Error('forge_pen_edits_empty');
  const base=await scoped();
  const opened=await call('forge_repository_document_open',{...base,requestId:'pen_'+randomUUID(),path:file});
  const doc=opened?.result??opened;
  let rev=doc?.revision??doc?.document?.revision;
  let text=doc?.content??doc?.document?.content??doc?.text??'';
  if(!Number.isSafeInteger(rev))throw Error('forge_pen_document_revision_unavailable');
  for(const [index,edit] of list.entries()){
    const {old,new:replacement}=edit;
    if(typeof old!=='string'||typeof replacement!=='string')throw Error('forge_pen_edit_invalid:'+index);
    const at=text.indexOf(old);
    if(at<0)throw Error('forge_pen_edit_not_found:'+index);
    if(text.indexOf(old,at+1)>=0)throw Error('forge_pen_edit_not_unique:'+index);
    const applied=await call('forge_repository_document_apply',{...base,requestId:'pen_'+randomUUID(),
      path:file,expectedRevision:rev,start:at,end:at+old.length,text:replacement});
    rev=applied?.result?.revision??applied?.revision??rev+1;
    text=text.slice(0,at)+replacement+text.slice(at+old.length);
  }
  const saved=await call('forge_repository_document_save',{...base,requestId:'pen_'+randomUUID(),
    path:file,expectedRevision:rev});
  print(saved?.result??saved);
}

async function write(file,localFile){
  const text=fs.readFileSync(localFile,'utf8');
  const base=await scoped();
  const opened=await call('forge_repository_document_open',{...base,requestId:'pen_'+randomUUID(),path:file});
  const doc=opened?.result??opened;
  const revision=doc?.revision??doc?.document?.revision;
  const current=doc?.content??doc?.document?.content??doc?.text??'';
  if(!Number.isSafeInteger(revision))throw Error('forge_pen_document_revision_unavailable: '+JSON.stringify(doc).slice(0,300));
  let rev=revision;
  if(current!==text){
    const applied=await call('forge_repository_document_apply',{...base,requestId:'pen_'+randomUUID(),
      path:file,expectedRevision:rev,start:0,end:current.length,text});
    rev=applied?.result?.revision??applied?.revision??rev+1;
  }
  const saved=await call('forge_repository_document_save',{...base,requestId:'pen_'+randomUUID(),
    path:file,expectedRevision:rev});
  print(saved?.result??saved);
}

const [command,...rest]=argv;
try{
  await open();
  switch(command){
    case 'status':print(await call('forge_app_status',{}));break;
    case 'tools':print((await rpc('tools/list',{})).tools.map(t=>t.name).join('\n'));break;
    case 'claim':print(await claim(rest.join(' ')||undefined));break;
    case 'release':{
      const c=savedClaim();if(!c){print('sem claim');break;}
      print(await call('forge_work_claim',{requestId:'pen_'+randomUUID(),projectId:c.projectId,
        taskId:c.taskId,action:'release',claimToken:c.claimToken,generation:c.generation}));
      fs.rmSync(claimFile,{force:true});break;
    }
    case 'note':{
      const [kind,...words]=rest;const c=savedClaim()??await claim();
      print(await call('forge_work_progress',{requestId:'pen_'+randomUUID(),projectId:c.projectId,
        taskId:c.taskId,claimToken:c.claimToken,generation:c.generation,kind,summary:words.join(' ')}));
      break;
    }
    case 'git-status':print(await call('forge_repository_git_status',await scoped()));break;
    case 'git-diff':print(await call('forge_repository_git_diff',{...await scoped(),...(rest[0]?{path:rest[0]}:{})}));break;
    case 'git-log':print(await call('forge_repository_git_log',await scoped()));break;
    case 'ls':print(await call('forge_repository_files_list',{...await scoped(),directory:rest[0]??''}));break;
    case 'read':print(await call('forge_repository_file_read',{...await scoped(),path:rest[0]}));break;
    case 'write':await write(rest[0],rest[1]);break;
    case 'edits':await edits(rest[0],rest[1]);break;
    case 'run':await run(rest);break;
    case 'call':print(await call(rest[0],JSON.parse(rest[1]??'{}')));break;
    default:print('uso: forge-pen status|tools|claim|release|note|git-status|git-diff|git-log|ls|read|write|run|call');
      process.exitCode=2;
  }
}catch(error){
  process.stderr.write('[forge] '+(error?.message??error)+'\n');
  process.exitCode=1;
}
