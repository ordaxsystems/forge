import test from 'node:test';
import assert from 'node:assert/strict';
import {mountForgeWorkbenchPanels} from '../desktop/forge-workbench-panels.mjs';

test('Canvas drafts and delayed note receipts stay with their original Task', async t=>{
  class Element {
    constructor(){this.value='';this.children=[];this.textContent='';this.handlers={};this.scrollHeight=0;this.scrollTop=0;this.clientHeight=0;this.classList={toggle(){}};}
    addEventListener(type,fn){this.handlers[type]=fn;}
    append(...items){this.children.push(...items)}
    replaceChildren(...items){this.children=items;}
    querySelectorAll(){return [];}
    setAttribute(){}
    focus(){}
  }
  const elements=new Map();
  const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)};
  const previous=globalThis.document;
  globalThis.document={getElementById:get,createElement:()=>new Element(),createTextNode:x=>x};
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous});
  let project='project_A',resolveNote,rejectNote,requests=[];
  const feed=id=>({schema:'ordax.forge.project-activity/1',project:{id},workUpdates:{schema:'forge.work-updates/1',projectId:id,entries:[],hasEarlier:false},userNoteInbox:{schema:'forge.user-note-inbox/1',projectId:id,pendingCount:0}});
  const api={orchestratorInvoke:async()=>feed(project),forgeUserNoteCreate:input=>{requests.push(input);return new Promise((res,rej)=>{resolveNote=res;rejectNote=rej})}};
  const ui=mountForgeWorkbenchPanels({api,getProjectId:()=>project,onPreviewChange(){}});
  const field=get('forgeLiveUserNoteText'),form=get('forgeLiveUserNoteForm'),send=get('forgeLiveUserNoteSend');
  const select=(taskId)=>ui.update(feed(project),{projectId:project,taskId});
  const stage=(taskId)=>ui.stageCanvasSelection({projectId:project,taskId,selection:{path:'/ba/salvador',tag:'h1',source:'src/pages/Territory.tsx',line:2}});
  select('task_A');assert.equal(stage('task_A'),true);const original=field.value;
  select('task_B');assert.equal(field.value,'');assert.equal(stage('task_A'),false);
  field.value='B draft';field.handlers.input();select('task_A');assert.equal(field.value,original);
  const first=form.handlers.submit({preventDefault(){}});assert.equal(send.disabled,true);
  select('task_B');assert.equal(field.value,'B draft');assert.equal(send.disabled,false);
  resolveNote({status:'succeeded',result:{recorded:true,projectId:'project_A',taskId:'task_A',source:'forge_local_user_note',seq:1}});await first;
  assert.equal(field.value,'B draft');select('task_A');assert.equal(field.value,'');
  select('task_B');const second=form.handlers.submit({preventDefault(){}});
  select('task_A');rejectNote(Error('transport lost'));await second;assert.equal(send.disabled,false);
  select('task_B');assert.equal(field.value,'B draft');assert.equal(send.disabled,true);assert.equal(stage('task_B'),false);
  await form.handlers.submit({preventDefault(){}});assert.equal(requests.length,2);
  project='project_B';select('task_B');assert.equal(field.value,'');assert.equal(send.disabled,false);
  project='project_A';select('task_B');assert.equal(field.value,'B draft');assert.equal(send.disabled,true);
  select('task_A');assert.equal(stage('task_A'),true);const preserved=field.value;
  ui.update(null,{projectId:project,taskId:'task_A'});
  assert.equal(send.disabled,true);assert.equal(stage('task_A'),false);
  assert.match(get('forgeLiveTaskContext').textContent,/não confirmado/);
  await form.handlers.submit({preventDefault(){}});assert.equal(requests.length,2);
  select('task_A');assert.equal(field.value,preserved);assert.equal(send.disabled,false);
  assert.match(get('forgeLiveTaskContext').textContent,/Task: task_A/);
});

test('live refresh preserves the recent-page boundary after history is expanded',async t=>{
  class Element {
    constructor(){this.value='';this.children=[];this.text='';this.handlers={};this.scrollHeight=0;this.scrollTop=0;this.clientHeight=0;this.classList={toggle(){}};this.dataset={};}
    get textContent(){return this.text+this.children.map(item=>typeof item==='string'?item:item.textContent).join('')}
    set textContent(value){this.text=String(value);this.children=[];}
    addEventListener(type,fn){this.handlers[type]=fn;}
    append(...items){this.children.push(...items);}
    replaceChildren(...items){this.children=items;}
    querySelectorAll(selector){return selector==='.fd-workbench-message'?this.children.filter(item=>item.className==='fd-workbench-message'):[];}
    setAttribute(){}
    focus(){}
  }
  const elements=new Map();
  const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
  const prior=globalThis.document;
  globalThis.document={getElementById:get,createElement:()=>new Element(),createTextNode:value=>value};
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior;});
  const projectId='project_history',taskId='task_history';
  const entry=seq=>({seq,taskId,kind:'checkpoint',source:'forge_mcp_claimed_work_progress',
    content:'Registro '+seq,createdAt:'2026-11-26T17:00:00Z',providerReplyVerified:false,externalEffectVerified:false});
  const feed=(entries,{hasEarlier=false,nextBeforeSeq=null}={})=>({schema:'ordax.forge.project-activity/1',
    project:{id:projectId},tasks:[{taskId,kind:'work',title:'Histórico'}],
    workUpdates:{schema:'forge.work-updates/1',projectId,entries,hasEarlier,nextBeforeSeq},
    userNoteInbox:{schema:'forge.user-note-inbox/1',projectId,pendingCount:0}});
  const api={orchestratorInvoke:async(_name,input)=>{
    assert.equal(input.beforeUpdateSeq,101);
    return feed(Array.from({length:30},(_,i)=>entry(100-i)),{hasEarlier:false});
  }};
  const ui=mountForgeWorkbenchPanels({api,getProjectId:()=>projectId,onPreviewChange(){}});
  const list=get('forgeLiveNarrationList'),status=get('forgeLiveNarrationStatus');
  ui.update(feed(Array.from({length:30},(_,i)=>entry(130-i)),{hasEarlier:true,nextBeforeSeq:101}),{projectId,taskId});
  await get('forgeLiveNarrationOlder').handlers.click();
  assert.equal(list.querySelectorAll('.fd-workbench-message').length,60);
  ui.update(feed(Array.from({length:30},(_,i)=>entry(131-i)),{hasEarlier:true,nextBeforeSeq:102}),{projectId,taskId});
  const rendered=list.querySelectorAll('.fd-workbench-message');
  assert.equal(rendered.length,61);
  assert.equal(rendered.filter(item=>item.textContent.includes('Registro 101')).length,1);
  assert.equal(rendered.filter(item=>item.textContent.includes('Registro 131')).length,1);
  assert.match(status.textContent,/61 registro\(s\) exibidos/);
});
