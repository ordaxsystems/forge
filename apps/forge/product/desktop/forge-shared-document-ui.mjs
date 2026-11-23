// The Forge renderer reads the exact SQLite document owned by Forge MCP.
// No filesystem, Git or GPT execution occurs in this passive presentation.
export function mountSharedDocumentViewer({api,getProjectId}={}){
  const root=document.getElementById('forgeLiveDocuments');
  const selection=document.getElementById('forgeLiveDocumentSelect');
  const viewer=document.getElementById('forgeLiveDocumentText');
  const status=document.getElementById('forgeLiveDocumentStatus');
  const evidence=document.getElementById('forgeLiveDocumentEvidence');
  if(!root||!selection||!viewer||!status||!evidence||
     typeof api?.orchestratorInvoke!=='function'||
     typeof getProjectId!=='function')return {refresh:async()=>{}};
  const key=row=>JSON.stringify([row.taskId,row.repository,row.path]);
  let activeKey=null,busy=false,again=false;
  let epoch=0,latestProject=null;
  async function update(){
    const projectId=getProjectId();
    const request=++epoch;
    if(!projectId){
      latestProject=null;activeKey=null;root.hidden=true;
      selection.replaceChildren();viewer.value='';
      return;
    }
    const packet=await api.orchestratorInvoke('repository_document_list',{projectId});
    if(epoch!==request||getProjectId()!==projectId)return;
    if(packet?.schema!=='forge.shared-document-list/1'||packet.projectId!==projectId||
       !Array.isArray(packet.documents))throw Error('forge_document_listing_invalid');
    if(!packet.documents.length){
      root.hidden=true;viewer.value='';selection.replaceChildren();
      latestProject=projectId;activeKey=null;return;
    }
    const changedProject=latestProject!==projectId;
    latestProject=projectId;root.hidden=false;
    const options=packet.documents.filter(d=>
      typeof d.taskId==='string'&&typeof d.repository==='string'&&
      typeof d.path==='string'&&Number.isSafeInteger(d.revision));
    if(!options.length){root.hidden=true;return;}
    const valid=options.find(d=>key(d)===activeKey);
    if(!valid||changedProject)activeKey=key(options[0]);
    const oldKey=selection.value;
    selection.replaceChildren();
    for(const doc of options){
      const opt=document.createElement('option');
      opt.value=key(doc);opt.textContent=doc.path+' · '+doc.repository+
        (doc.dirty?' · rascunho':' · salvo');
      selection.append(opt);
    }
    selection.value=activeKey;
    if(selection.value!==activeKey){
      activeKey=key(options[0]);selection.value=activeKey;
    }
    const selected=options.find(d=>key(d)===activeKey);
    const snapshot=await api.orchestratorInvoke('repository_document_snapshot',{
      projectId,taskId:selected.taskId,
      repository:selected.repository,path:selected.path});
    if(epoch!==request||getProjectId()!==projectId||key(selected)!==activeKey)return;
    if(snapshot?.schema!=='forge.shared-document/1'||
       snapshot.projectId!==projectId||snapshot.taskId!==selected.taskId||
       snapshot.repository!==selected.repository||snapshot.path!==selected.path||
       typeof snapshot.content!=='string'||!Number.isSafeInteger(snapshot.revision))
      throw Error('forge_document_snapshot_invalid');
    if(viewer.value!==snapshot.content){
      const top=viewer.scrollTop;
      viewer.value=snapshot.content;viewer.scrollTop=top;
    }
    status.textContent='Revisão '+snapshot.revision+
      (snapshot.dirty?' · NÃO SALVO':' · salvo');
    evidence.textContent=snapshot.dirty
      ?'Texto aplicado pelo Forge MCP e persistido no rascunho; o arquivo do repositório ainda não foi substituído.'
      :'Arquivo confirmado no último salvamento Forge. SHA base '+snapshot.baseSha256.slice(0,12)+'.';
    if(oldKey!==selection.value)viewer.scrollTop=0;
  }
  async function refresh(){
    if(busy){again=true;return;}
    busy=true;
    try{
      do{
        again=false;
        try{await update();}
        catch(error){
          status.textContent='Não foi possível conferir o rascunho.';
          evidence.textContent=String(error?.message||'erro de sincronização').slice(0,140);
        }
      }while(again);
    }finally{busy=false;}
  }
  selection.addEventListener('change',()=>{
    activeKey=selection.value;void refresh();
  });
  api.onOrchestratorChanged?.(()=>{void refresh()});
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)void refresh();
  });
  // The existing renderer event bus notifies immediately for MCP changes.
  // This lightweight safety refresh only runs while the visible panel is open,
  // including in the Node Host browser when the event bridge reconnects.
  setInterval(()=>{
    if(document.hidden||root.hidden||!getProjectId())return;
    void refresh();
  },1500);
  return {refresh};
}
