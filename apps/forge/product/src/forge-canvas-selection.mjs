import {isForgeCanvasRoute} from './forge-canvas-route.mjs';
// Source hints are not verified file authority.
export function normalizeCanvasSelection(value){
  if(!value||typeof value!=='object'||!isForgeCanvasRoute(value.path)||
    typeof value.tag!=='string'||!/^[a-z][a-z0-9-]{0,39}$/.test(value.tag))return null;
  const source=typeof value.source==='string'&&value.source.length<=240&&value.source.trim()===value.source&&
    /^(?:src|app|pages|components|lib)\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:tsx|jsx|ts|js|mjs|vue|svelte)$/.test(value.source)?value.source:null;
  const line=source&&Number.isSafeInteger(value.line)&&value.line>0&&value.line<=1000000?value.line:null;
  const component=typeof value.component==='string'&&/^[A-Za-z_$][A-Za-z0-9_$.-]{0,79}$/.test(value.component)?value.component:null;
  return {path:value.path,tag:value.tag,source,line,component};
}
// A renderer-local admission ledger, not a second Task store or file grant.
// A repeated stage acknowledgement must never append the same draft twice.
export function createCanvasStageLedger(){
  const receipts=new Map();
  return ({stageId,projectId,taskId,processId,previewKey,selection},apply)=>{
    if(typeof stageId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(stageId)||
       !projectId||!taskId||!processId||!previewKey||typeof apply!=='function')return false;
    const normalized=normalizeCanvasSelection(selection);
    if(!normalized)return false;
    const identity=JSON.stringify([projectId,taskId,processId,previewKey,normalized]);
    const previous=receipts.get(stageId);
    if(previous)return previous.identity===identity?previous.accepted:false;
    const receipt={identity,accepted:null};
    receipts.set(stageId,receipt);
    // If the renderer throws after a possible effect, do not acknowledge
    // success, replay or claim rejection. The wrapper reports uncertainty.
    try{receipt.accepted=apply(normalized)===true;}catch{}
    return receipt.accepted;
  };
}
// Preserve existing component tags; never treat identifiers as file authority.
export function canvasSelectionHint(element,path,normalize){
  for(let node=element;node;node=node.parentElement){
    const get=name=>node.getAttribute(name);
    const component=get('data-component-name')||get('data-lov-name');
    const explicit=normalize({path,tag:element.localName,source:get('data-component-path'),line:Number(get('data-component-line')||0),component});
    if(explicit?.source)return explicit;
    for(const attr of ['data-component-id','data-lov-id']){
      const raw=get(attr)||'';
      const match=/^((?:src|app|pages|components|lib)\/[^:]+):(\d+)(?::\d+)?$/.exec(raw.replaceAll('\\','/'));
      if(!match)continue;
      const hint=normalize({path,tag:element.localName,source:match[1],line:Number(match[2]),component});
      if(hint?.source)return hint;
    }
  }
  return normalize({path,tag:element.localName,source:null,line:null,component:null});
}
export function normalizeCanvasInspection(value,normalize=normalizeCanvasSelection){
  if(value?.schema!=='forge.canvas.inspection/2'||!isForgeCanvasRoute(value.path)||
     !['width','height'].every(k=>Number.isSafeInteger(value.viewport?.[k])&&
       value.viewport[k]>0&&value.viewport[k]<=100000)||
     !Array.isArray(value.elements)||value.elements.length>80||value.inputValuesIncluded!==false)return null;
  const bounded=value.elements.map(item=>{
    const selection=normalize(item);
    if(!selection||selection.path!==value.path||!item.rect||!['x','y','width','height'].every(k=>
      Number.isSafeInteger(item.rect[k])&&Math.abs(item.rect[k])<=100000)||
      item.rect.width<=0||item.rect.height<=0||
      item.rect.x>=value.viewport.width||item.rect.y>=value.viewport.height||
      item.rect.x+item.rect.width<=0||item.rect.y+item.rect.height<=0)return null;
    return {...selection,rect:{x:item.rect.x,y:item.rect.y,width:item.rect.width,height:item.rect.height}};
  });
  if(bounded.some(item=>!item))return null;
  return {schema:value.schema,path:value.path,viewport:{width:value.viewport.width,height:value.viewport.height},
    elements:bounded,inputValuesIncluded:false,truncated:value.truncated===true};
}
export function inspectCanvasElements(normalize,selectionHint){
  const elements=[],path=location.pathname,viewport={width:innerWidth,height:innerHeight};
  let truncated=false;
  const candidates=document.querySelectorAll('h1,h2,h3,button,a[href],main,section,article,nav,[data-component-path],[data-component-id],[data-lov-id]');
  for(const el of candidates){
    if(el.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[hidden],[aria-hidden="true"]'))continue;
    // Native visibility also checks opacity/content visibility on ancestors.
    if(typeof el.checkVisibility==='function'&&!el.checkVisibility({
      opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true}))continue;
    const r=el.getBoundingClientRect(),style=getComputedStyle(el);
    if(r.width<3||r.height<3||r.right<=0||r.bottom<=0||r.left>=innerWidth||r.top>=innerHeight||style.visibility==='hidden'||style.display==='none')continue;
    const selection=selectionHint(el,path,normalize);
    if(!selection)continue;
    const rect={x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)};
    if(rect.x+rect.width<=0||rect.y+rect.height<=0||rect.x>=viewport.width||rect.y>=viewport.height)continue;
    if(elements.length===80){truncated=true;break;}
    elements.push({...selection,rect});
  }
  return {schema:'forge.canvas.inspection/2',path,viewport,elements,inputValuesIncluded:false,truncated};
}
export function mountCanvasChild({parentOrigin,projectId},normalize,selectionHint,inspect){
  if(window.parent===window)return;
  let active=null,overlay=null,timer=null;
  const blocked='input,textarea,select,option,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';
  function stop(){
    if(!active)return;
    active=null;clearTimeout(timer);overlay?.remove();overlay=null;
    for(const type of ['pointerdown','pointerup','click','pointermove','keydown'])document.removeEventListener(type,handle,true);
  }
  function handle(event){
    if(!active||!event.isTrusted)return;
    if(event.type==='keydown'){if(event.key==='Escape')stop();return;}
    const el=event.target instanceof Element?event.target:null;
    if(!el)return;
    if(event.type==='pointermove'){
      const r=el.getBoundingClientRect();
      Object.assign(overlay.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',display:el.closest(blocked)?'none':'block'});return;
    }
    event.preventDefault();event.stopImmediatePropagation();
    if(event.type!=='click'||el.closest(blocked))return;
    const result=selectionHint(el,location.pathname,normalize);
    const requestId=active;stop();
    if(result)parent.postMessage({type:'forge.canvas.selected/1',projectId,requestId,selection:result},parentOrigin);
  }
  window.addEventListener('message',event=>{
    const m=event.data;
    if(event.origin!==parentOrigin||event.source!==parent||m?.projectId!==projectId||typeof m.requestId!=='string'||!/^[a-f0-9-]{36}$/.test(m.requestId))return;
    if(m.type==='forge.canvas.inspect/1'){
      parent.postMessage({type:'forge.canvas.inspected/1',projectId,requestId:m.requestId,
        inspection:inspect(normalize,selectionHint)},parentOrigin);return;
    }
    if(m.type==='forge.canvas.cancel/1'){if(active===m.requestId)stop();return;}
    if(m.type!=='forge.canvas.pick/1')return;
    if(active===m.requestId){parent.postMessage({type:'forge.canvas.ready/1',projectId,requestId:active},parentOrigin);return;}
    stop();active=m.requestId;
    overlay=document.createElement('div');overlay.setAttribute('aria-hidden','true');
    Object.assign(overlay.style,{position:'fixed',pointerEvents:'none',zIndex:'2147483647',outline:'2px solid #edaa42',background:'rgba(237,170,66,.12)',display:'none'});
    document.body.append(overlay);
    for(const type of ['pointerdown','pointerup','click','pointermove','keydown'])document.addEventListener(type,handle,true);
    timer=setTimeout(stop,20000);
    parent.postMessage({type:'forge.canvas.ready/1',projectId,requestId:active},parentOrigin);
  });
  window.addEventListener('pagehide',stop);
}
export function buildCanvasDevScript(config){
  return 'const isForgeCanvasRoute='+isForgeCanvasRoute.toString()+';const normalizeCanvasSelection='+normalizeCanvasSelection.toString()+';const canvasSelectionHint='+canvasSelectionHint.toString()+';const inspectCanvasElements='+inspectCanvasElements.toString()+';('+mountCanvasChild.toString()+')('+JSON.stringify(config)+',normalizeCanvasSelection,canvasSelectionHint,inspectCanvasElements);';
}
export function mountCanvasParent(frame,scope,normalize,normalizeInspection){
  const bar=document.createElement('div');bar.className='canvas-toolbar';
  const pick=document.createElement('button');pick.type='button';pick.textContent='Selecionar elemento';
  const status=document.createElement('span');status.setAttribute('role','status');status.textContent='Navegação livre';
  const use=document.createElement('button');use.type='button';use.textContent='Usar na solicitação';use.hidden=true;
  const viewport=document.createElement('select');viewport.setAttribute('aria-label','Largura da página');
  for(const [value,label] of [['full','Adaptável'],['390','Mobile · 390 px'],['768','Tablet · 768 px']]){
    const option=document.createElement('option');option.value=value;option.textContent=label;viewport.append(option);
  }
  viewport.addEventListener('change',()=>{if(!['full','390','768'].includes(viewport.value))return;frame.style.width=viewport.value==='full'?'100%':viewport.value+'px';});
  bar.append(pick,viewport,status,use);document.body.prepend(bar);
  let requestId=null,timer=null,retry=null,selection=null,stageId=null,stageTimer=null;
  let inspectionId=null,inspectionTimer=null;
  function finishInspection(inspection){
    if(!inspectionId)return;
    const id=inspectionId;inspectionId=null;clearTimeout(inspectionTimer);
    parent.postMessage({type:'forge.canvas.shell-inspected/1',requestId:id,
      projectId:scope.projectId,taskId:scope.taskId,processId:scope.processId,inspection},location.origin);
  }
  function cancel(message){
    if(requestId)frame.contentWindow?.postMessage({type:'forge.canvas.cancel/1',projectId:scope.projectId,requestId},scope.productOrigin);
    requestId=null;clearTimeout(timer);clearInterval(retry);pick.textContent='Selecionar elemento';status.textContent=message;
  }
  pick.addEventListener('click',event=>{
    if(!event.isTrusted||stageId)return;
    if(requestId){cancel('Navegação livre');return;}
    selection=null;use.hidden=true;requestId=crypto.randomUUID();
    pick.textContent='Cancelar seleção';status.textContent='Conectando adaptador DEV…';
    const send=()=>{if(requestId)frame.contentWindow?.postMessage({type:'forge.canvas.pick/1',projectId:scope.projectId,requestId},scope.productOrigin);};
    send();retry=setInterval(send,700);
    timer=setTimeout(()=>cancel('Adaptador DEV indisponível ou seleção expirada'),21000);
  });
  window.addEventListener('message',event=>{
    const m=event.data;
    if(event.origin===location.origin&&event.source===parent&&m?.type==='forge.canvas.shell-inspect/1'&&
       typeof m.requestId==='string'&&/^[a-f0-9-]{36}$/.test(m.requestId)){
      if(inspectionId)return;
      inspectionId=m.requestId;
      inspectionTimer=setTimeout(()=>finishInspection(null),1200);
      frame.contentWindow?.postMessage({type:'forge.canvas.inspect/1',projectId:scope.projectId,requestId:inspectionId},scope.productOrigin);
      return;
    }
    if(event.origin===scope.productOrigin&&event.source===frame.contentWindow&&inspectionId&&
       m?.type==='forge.canvas.inspected/1'&&m.projectId===scope.projectId&&m.requestId===inspectionId){
      finishInspection(normalizeInspection(m.inspection,normalize));return;
    }
    if(event.origin===location.origin&&event.source===parent&&stageId&&m?.type==='forge.canvas.staged/1'&&m.stageId===stageId&&m.projectId===scope.projectId&&m.taskId===scope.taskId&&m.processId===scope.processId&&typeof m.accepted==='boolean'){
      clearTimeout(stageTimer);stageId=null;pick.disabled=false;
      status.textContent=m.accepted?'Seleção adicionada ao rascunho. Revise e envie à Task.':'Rascunho indisponível ou fora do escopo; seleção não adicionada.';
      use.hidden=m.accepted;return;
    }
    if(event.origin!==scope.productOrigin||event.source!==frame.contentWindow||!requestId||m?.projectId!==scope.projectId||m.requestId!==requestId)return;
    if(m.type==='forge.canvas.ready/1'){clearInterval(retry);status.textContent='Clique em um elemento da página';return;}
    if(m.type!=='forge.canvas.selected/1')return;
    const result=normalize(m.selection);if(!result)return;
    selection=result;
    cancel('Elemento: '+result.tag+(result.source?' · '+result.source+(result.line?':'+result.line:'')+' (fonte candidata)':' · fonte não identificada'));
    use.hidden=!scope.taskId;
  });
  use.addEventListener('click',event=>{
    if(!event.isTrusted||!selection||!scope.taskId||stageId)return;
    stageId=crypto.randomUUID();pick.disabled=true;use.hidden=true;
    status.textContent='Confirmando inclusão no rascunho…';
    parent.postMessage({type:'forge.canvas.stage/1',stageId,projectId:scope.projectId,taskId:scope.taskId,processId:scope.processId,selection},location.origin);
    stageTimer=setTimeout(()=>{stageId=null;pick.disabled=false;status.textContent='Inclusão não confirmada. Confira o rascunho antes de selecionar novamente.';},5000);
  });
  frame.addEventListener('load',()=>{finishInspection(null);selection=null;use.hidden=true;clearTimeout(stageTimer);stageId=null;pick.disabled=false;cancel('Navegação livre');});
}
export function buildCanvasParentScript(scope){
  return 'const isForgeCanvasRoute='+isForgeCanvasRoute.toString()+';const normalizeCanvasSelection='+normalizeCanvasSelection.toString()+';const normalizeCanvasInspection='+normalizeCanvasInspection.toString()+';('+mountCanvasParent.toString()+')(f,'+JSON.stringify(scope)+',normalizeCanvasSelection,normalizeCanvasInspection);';
}
