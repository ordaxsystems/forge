// Every tools/call that enters through the Owner-local Forge MCP ingress
// ("the hand") is written to the Task timeline, so the App ("the pen") shows
// each read, write, command and log, down to a single comma. Reuses the
// existing immutable events table; never stores bearer or claim tokens.
import {readDedicatedForgeProject} from './forge-dedicated-project.mjs';
import {ownerActionScope,forgeActivityClient} from './forge-activity-scope.mjs';

export const FORGE_OWNER_ACTION_EVENT='forge.owner_action.recorded';
export const FORGE_OWNER_ACTION_SOURCE='forge_owner_local_mcp';
const PROJECT=/^project_[A-Za-z0-9-]{1,160}$/;
const TASK=/^task_[A-Za-z0-9-]{1,160}$/;
const SECRET_KEY=/token|secret|authorization|password|cookie/i;
const TEXT_KEY=/^(?:stdout|stderr|output|logs?|tail|text|content|diff|patch|lines|entries|files|preview)$/i;
const MAX_TARGET=300,MAX_DETAIL=1800;

const clip=(value,max)=>value.length>max?value.slice(0,max-1)+'…':value;

export function redactOwnerActionValue(value,depth=0){
  if(depth>6)return '[…]';
  if(Array.isArray(value))return value.slice(0,80).map(item=>redactOwnerActionValue(item,depth+1));
  if(!value||typeof value!=='object')return value;
  const out={};
  for(const [key,item] of Object.entries(value)){
    if(SECRET_KEY.test(key))continue;
    out[key]=redactOwnerActionValue(item,depth+1);
  }
  return out;
}

function textFields(value,found=[],depth=0){
  if(depth>5||!value||typeof value!=='object')return found;
  for(const [key,item] of Object.entries(value)){
    if(SECRET_KEY.test(key))continue;
    if(TEXT_KEY.test(key)){
      if(typeof item==='string'&&item.trim())found.push(item);
      else if(Array.isArray(item)&&item.length)
        found.push(item.map(x=>typeof x==='string'?x:
          (x&&typeof x==='object'?(x.text??x.line??x.path??x.name??JSON.stringify(redactOwnerActionValue(x))):String(x))).join('\n'));
    }else if(item&&typeof item==='object')textFields(item,found,depth+1);
  }
  return found;
}

export function ownerActionTarget(args={}){
  if(Array.isArray(args.argv)){
    // Show what a person would type: "npx vitest …", not node.exe + npx-cli.js paths.
    const shown=[...args.argv];
    if(/node(\.exe)?$/i.test(shown[0]||'')&&/(npm|npx)-cli\.js$/i.test(shown[1]||''))
      shown.splice(0,2,/npx-cli/i.test(shown[1])?'npx':'npm');
    else if(/node(\.exe)?$/i.test(shown[0]||''))shown[0]='node';
    return clip(shown.join(' '),MAX_TARGET);
  }
  for(const key of ['path','directory','processId','destination'])
    if(typeof args[key]==='string'&&args[key])return clip(args[key],MAX_TARGET);
  if(typeof args.summary==='string')return clip(args.summary.split(/\r?\n/)[0],MAX_TARGET);
  if(typeof args.action==='string')return args.action;
  return '';
}

export function ownerActionDetail(operation,args={},output,error=null){
  if(error)return clip('Erro: '+String(error?.message||error),MAX_DETAIL);
  if(operation==='work_progress'&&typeof args.summary==='string')return clip(args.summary,MAX_DETAIL);
  if(operation==='repository_document_apply'&&typeof args.text==='string')
    return clip(`Trecho ${args.start}–${args.end} (rev ${args.expectedRevision}) substituído por:\n${args.text}`,MAX_DETAIL);
  if(operation==='repository_process_start'){
    const r=output?.result??output??{};
    return clip(`Processo ${r.processId??'?'} · estado ${r.state??'?'} · HEAD ${String(r.gitHeadSha??'?').slice(0,12)}`+
      (r.ownerProcessGrantVerified===true?' · permissão do Owner verificada':''),MAX_DETAIL);
  }
  if(operation==='repository_document_save'){
    const r=output?.result??output??{};
    return clip(`Salvo ${r.path??args.path??''} · rev ${r.revision??args.expectedRevision??'?'}`+
      (r.sha256?' · SHA '+String(r.sha256).slice(0,16):'')+(r.verified===true?' · verificado':''),MAX_DETAIL);
  }
  const texts=textFields(output);
  if(texts.length)return clip(texts.join('\n'),MAX_DETAIL);
  const result=output?.result??output;
  return clip(JSON.stringify(redactOwnerActionValue(result))??'',MAX_DETAIL);
}

export function ownerActionOutcome(output,error=null){
  if(error)return 'failed';
  const status=output?.status??output?.result?.status;
  return typeof status==='string'&&/^[a-z_]{2,40}$/.test(status)?status:'ok';
}

function resolveTask(db,projectId,taskId){
  if(TASK.test(taskId||'')&&db.prepare(`SELECT 1 FROM lab_task_bindings
      WHERE project_id=? AND task_id=? AND kind='work'`).get(projectId,taskId))
    return taskId;
  return db.prepare(`SELECT b.task_id AS taskId FROM lab_task_bindings b
      JOIN tasks t ON t.id=b.task_id
    WHERE b.project_id=? AND b.kind='work'
    ORDER BY t.updated_at DESC,t.rowid DESC LIMIT 1`).get(projectId)?.taskId??null;
}

const INGRESS=new Set(['owner_loopback','remote_gateway']);
export function recordOwnerAction(store,{operation,toolName=null,args={},output=null,error=null,
  ingress='owner_loopback',client=null,durationMs=null}={}){
  const db=store?.db;
  if(!db||typeof store.event!=='function'||typeof operation!=='string')return null;
  const projectId=PROJECT.test(args?.projectId||'')?args.projectId:
    readDedicatedForgeProject(store)?.projectId??null;
  if(!PROJECT.test(projectId||''))return null;
  const taskId=resolveTask(db,projectId,args?.taskId);
  if(!taskId)return null;
  const payload={projectId,taskId,source:FORGE_OWNER_ACTION_SOURCE,
    ingress:INGRESS.has(ingress)?ingress:'owner_loopback',
    // Which activity this belongs to: the project's, or the Forge's own
    // (instance operations and scheduled maintenance). Storage is unchanged;
    // the projection uses it to keep each project's timeline its own.
    scope:ownerActionScope({operation,client}),
    client:forgeActivityClient(client),
    operation,tool:typeof toolName==='string'?toolName.slice(0,120):null,
    target:ownerActionTarget(args||{}),
    outcome:ownerActionOutcome(output,error),
    detail:ownerActionDetail(operation,args||{},output,error),
    commandId:typeof output?.commandId==='string'?output.commandId.slice(0,120):null,
    // F1/R1-B: Forge execution time in ms, when measured (tools/call).
    // Absent when unmeasured — never 0 fabricated.
    ...(Number.isInteger(durationMs)&&durationMs>=0?{durationMs}:{})};
  store.event(taskId,FORGE_OWNER_ACTION_EVENT,payload);
  return payload;
}
