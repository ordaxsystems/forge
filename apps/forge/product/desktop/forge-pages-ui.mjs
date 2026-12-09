// Canonical Forge Pages UI. A renderer of the existing Project/Space Store,
// never a second writer, local replica, provider loop, or repository editor.
import {renderForgeMarkdown} from './forge-markdown-view.mjs';

const PAGE_SCHEMA='forge.project-page/1';
const LIST_SCHEMA='forge.project-page-list/1';
const BYTE_LIMIT=65536;
const utf8Bytes=value=>new TextEncoder().encode(value).length;

// F3: a Spec is a Page of kind 'spec'. Its checklist is plain Markdown task items.
export function forgeSpecProgress(content){
  const items=typeof content==='string'?content.match(/^[ \t]*[-*][ \t]+\[[ xX]\]/gm)||[]:[];
  const done=items.filter(item=>/\[[xX]\]/.test(item)).length;
  return {done,total:items.length};
}

export function forgePageInput(title,content){
  const normalized=typeof title==='string'?title.trim():'';
  if(!normalized||normalized.length>180||
     /[\r\n\u0000-\u001f\u007f]/u.test(normalized)||
     typeof content!=='string'||utf8Bytes(content)>BYTE_LIMIT)
    throw Error('forge_page_editor_invalid_input');
  return {title:normalized,content};
}
export function forgePageReadback(receipt,readback,{projectId,title,content}){
  const proof=receipt?.result;
  return receipt?.status==='succeeded'&&
    proof?.schema===PAGE_SCHEMA&&readback?.schema===PAGE_SCHEMA&&
    proof.projectId===projectId&&readback.projectId===projectId&&
    readback.pageId===proof.pageId&&readback.revision===proof.revision&&
    /^[a-f0-9]{64}$/.test(proof.sha256)&&
    readback.sha256===proof.sha256&&readback.title===title&&
    readback.content===content;
}

export function mountForgePagesUi({invoke,getProjectId,onRefresh}={}){
  if(typeof invoke!=='function'||typeof getProjectId!=='function'||
     typeof onRefresh!=='function')throw Error('forge_page_ui_ports_required');
  let active=false,scope=null,pages=null,selected=null,draft=null,
      message='',error='',truncated=false,busy=false,outcomeUncertain=false,
      generation=0,pollBusy=false,pollTimer=null,
      links=null,linksError='',linksTruncated=false,
      searchTerm='',searchDraft='',nextCursor=null,loadingMore=false;
  const alive=(projectId,token)=>active&&scope===projectId&&
    getProjectId()===projectId&&generation===token;

  const element=(tag,className,text)=>{
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text!==undefined)node.textContent=text;
    return node;
  };
  const button=(label,fn)=>{
    const node=element('button','fd-page-action',label);
    node.type='button';node.addEventListener('click',fn);return node;
  };
  const note=(host,text)=>host.append(element('p','fd-page-provenance',text));
  const redraw=()=>{if(active)onRefresh();};
  const listSignature=rows=>JSON.stringify(rows.map(page=>
    [page.pageId,page.revision,page.sha256]));

  function render(host){
    host.replaceChildren();
    if(!active||scope!==getProjectId()){
      note(host,'Escolha um projeto Forge para consultar suas Pages.');return;
    }
    if(draft){
      const title=element('h4','fd-page-title',
        draft.pageId?'Editar Page · revisão '+draft.expectedRevision:'Nova Page');
      const form=element('form','fd-page-editor');
      const nameLabel=element('label','', 'Título');
      const name=element('input');
      name.type='text';name.id='forgePageTitleInput';nameLabel.htmlFor=name.id;
      name.required=true;name.maxLength=180;
      name.value=draft.title;name.disabled=busy;
      name.addEventListener('input',()=>{
        draft.title=name.value;draft.dirty=true;renderDraftPreview();
      });
      const bodyLabel=element('label','', 'Conteúdo Markdown');
      const body=element('textarea');
      body.id='forgePageMarkdownInput';bodyLabel.htmlFor=body.id;
      body.rows=18;body.spellcheck=false;body.value=draft.content;
      body.disabled=busy;
      const editorWorkspace=element('div','fd-page-editor-workspace');
      const sourcePane=element('section','fd-page-editor-source');
      sourcePane.append(bodyLabel,body);
      const previewPane=element('section','fd-page-editor-live-preview');
      previewPane.setAttribute('aria-label','Prévia em Markdown');
      previewPane.append(element('h5','fd-page-editor-subheading','Prévia ao vivo'));
      const preview=element('article','fd-page-preview fd-markdown');
      preview.setAttribute('aria-label','Prévia do conteúdo da Page');
      function renderDraftPreview(){
        preview.replaceChildren();
        if(!draft.content.trim()){
          preview.append(element('p','fd-page-provenance','A prévia aparecerá quando houver conteúdo Markdown.'));
          return;
        }
        renderForgeMarkdown(preview,draft.content,{omitHeading:draft.title});
      }
      renderDraftPreview();
      body.addEventListener('input',()=>{
        draft.content=body.value;draft.dirty=true;renderDraftPreview();
      });
      editorWorkspace.append(sourcePane,previewPane);
      previewPane.append(preview);
      const actions=element('div','fd-page-actions');
      const save=element('button','fd-page-action fd-page-primary',
        busy?'Salvando...':'Salvar Page');
      save.type='submit';save.disabled=busy||outcomeUncertain;
      const cancel=button('Cancelar',()=>{
        if(draft.dirty&&!window.confirm('Descartar alterações não salvas?'))return;
        draft=null;message='';outcomeUncertain=false;redraw();
      });
      cancel.disabled=busy;
      form.addEventListener('submit',event=>{event.preventDefault();void savePage();});
      actions.append(save,cancel);
      form.append(nameLabel,name,editorWorkspace,
        element('small','fd-page-provenance',
          'Markdown puro · até 64 KiB UTF-8 · salva no Forge, não no Git.'),
        actions);
      host.append(title);
      if(message){
        const status=element('p','fd-page-notice',message);
        status.setAttribute('role','status');host.append(status);
      }
      host.append(form);
      if(outcomeUncertain){
        host.append(button('Conferir sem repetir a gravação',()=>{
          draft=null;message='';outcomeUncertain=false;
          void refreshList();
        }));
      }
      return;
    }
    if(selected){
      host.append(button('Voltar às Pages',()=>{
        selected=null;message='';void refreshList();
      }));
      host.append(element('h4','fd-page-title',selected.title));
      if(selected.kind==='spec'){
        const progress=forgeSpecProgress(selected.content);
        note(host,'Spec · checklist '+progress.done+'/'+progress.total+(progress.total?' concluídos.':' (sem itens).'));
      }
      note(host,'Revisão '+selected.revision+' · SHA-256 '+
        selected.sha256.slice(0,12)+' · estado Forge, não publicação Git');
      const actions=element('div','fd-page-actions');
      actions.append(button('Editar Page',()=>{
        draft={projectId:scope,pageId:selected.pageId,
          expectedRevision:selected.revision,title:selected.title,
          content:selected.content,dirty:false};
        message='';redraw();
      }),button('Reler revisão e vínculos',()=>void openPage(selected.pageId)));
      host.append(actions);
      if(message){
        const status=element('p','fd-page-notice',message);
        status.setAttribute('role','status');host.append(status);
      }
      const preview=element('article','fd-page-preview fd-markdown');
      preview.setAttribute('aria-label','Conteúdo da Page');
      renderForgeMarkdown(preview,selected.content,{omitHeading:selected.title});
      host.append(preview);
      const linked=element('section','fd-page-linked-tasks');
      linked.append(element('h4','fd-page-title','Tasks relacionadas'));
      if(linksError)note(linked,linksError);
      else if(links===null)note(linked,'Consultando referências do projeto no Forge...');
      else if(links.length===0)note(linked,'Nenhuma Task vinculada a esta Page. O GPT pode registrar a relação pelo OrdaX MCP.');
      else for(const link of links){
        const row=element('p','fd-page-task-reference');
        row.append(element('strong','',link.taskTitle),
          element('small','',link.taskId+' · referência, não prova de execução'));
        linked.append(row);
      }
      if(linksTruncated)note(linked,'Primeiras 100 relações; paginação pendente.');
      host.append(linked);
      return;
    }
    const actions=element('div','fd-page-actions');
    actions.append(button('Nova Page',()=>{
      draft={projectId:scope,pageId:null,expectedRevision:null,
        title:'',content:'',dirty:false};
      error='';message='';redraw();
    }),button('Nova Spec',()=>{
      draft={projectId:scope,pageId:null,expectedRevision:null,kind:'spec',
        title:'',content:'# Objetivo\n\n# Requisitos\n\n# Tarefas\n- [ ] \n\n# Critérios de aceite\n',dirty:false};
      error='';message='';redraw();
    }),button('Atualizar Pages',()=>void refreshList()));
    host.append(actions);
    const search=element('form','fd-page-search');
    const label=element('label','', 'Buscar no título e conteúdo');
    const field=element('input');
    field.id='forgePagesSearchInput';label.htmlFor=field.id;
    field.type='search';field.maxLength=120;field.placeholder='Pesquisar Pages…';
    field.value=searchDraft;
    field.addEventListener('input',()=>{searchDraft=field.value;});
    const submit=element('button','fd-page-action','Buscar');submit.type='submit';
    search.addEventListener('submit',event=>{
      event.preventDefault();searchTerm=searchDraft.trim();void refreshList();
    });
    search.append(label,field,submit);
    if(searchTerm)search.append(button('Limpar',()=>{
      searchTerm='';searchDraft='';void refreshList();
    }));
    host.append(search);
    if(error){note(host,error);return;}
    if(!pages){note(host,'Consultando Pages do projeto...');return;}
    note(host,pages.length+' Pages carregadas'+(searchTerm?' para esta pesquisa':'')+'.');
    if(!pages.length){note(host,'Nenhuma Page registrada neste projeto.');return;}
    for(const page of pages){
      const row=element('div','fd-item');
      const marker=element('span','fd-item-marker');
      marker.setAttribute('aria-hidden','true');
      const copy=element('div');
      copy.append(element('strong','',page.title),
        element('small','',(page.kind==='spec'?'Spec · ':'')+'Revisão '+page.revision+' · SHA-256 '+page.sha256.slice(0,12)));
      row.append(marker,copy,button('Abrir Page',()=>void openPage(page.pageId)));
      host.append(row);
    }
    if(truncated){
      const more=button(loadingMore?'Carregando…':'Carregar mais Pages',()=>void loadMore());
      more.disabled=loadingMore||!nextCursor;host.append(more);
    }
  }
  function validPageList(result,projectId,query){
    return result?.schema===LIST_SCHEMA&&result.projectId===projectId&&
      result.query===query&&Array.isArray(result.pages)&&
      result.pages.length<=25&&result.pages.every(page=>
        page.projectId===projectId&&typeof page.pageId==='string'&&
        typeof page.title==='string'&&typeof page.sha256==='string')&&
      (result.hasMore===true
        ?typeof result.nextCursor==='string'&&result.nextCursor.length>0&&
          result.nextCursor.length<=512
        :result.nextCursor===null);
  }
  async function loadMore(){
    if(!active||!pages||!nextCursor||loadingMore||draft||selected)return;
    const projectId=scope,token=generation,query=searchTerm,cursor=nextCursor;
    loadingMore=true;redraw();
    try{
      const result=await invoke('project_pages_list',{projectId,query,limit:25,cursor});
      if(!alive(projectId,token)||draft||selected||searchTerm!==query)return;
      if(!validPageList(result,projectId,query)||
         (result.hasMore&&result.nextCursor===cursor))
        throw Error('forge_page_cursor_unverified');
      const known=new Set(pages.map(page=>page.pageId));
      if(result.pages.some(page=>known.has(page.pageId)))
        throw Error('forge_page_cursor_duplicate');
      pages=[...pages,...result.pages];
      truncated=result.hasMore===true;
      nextCursor=result.nextCursor??null;
      error='';
    }catch{
      if(alive(projectId,token))error='Lote não confirmado. Nenhuma Page duplicada foi adicionada.';
    }finally{
      loadingMore=false;
      if(alive(projectId,token))redraw();
    }
  }
  async function refreshList(){
    const projectId=scope,token=++generation;
    if(!active||!projectId)return;
    const query=searchTerm;
    pages=null;selected=null;error='';truncated=false;nextCursor=null;
    loadingMore=false;redraw();
    try{
      const result=await invoke('project_pages_list',{projectId,query,limit:25});
      if(!alive(projectId,token)||draft||searchTerm!==query)return;
      if(!validPageList(result,projectId,query))
        throw Error('forge_page_list_unverified');
      pages=result.pages;truncated=result.hasMore===true;
      nextCursor=result.nextCursor??null;
    }catch{
      if(!alive(projectId,token)||draft)return;
      error='Não foi possível consultar as Pages neste projeto.';
    }
    if(alive(projectId,token))redraw();
  }
  async function refreshPageLinks(projectId,pageId,token){
    try{
      const result=await invoke('project_page_task_links',{projectId,pageId});
      if(!alive(projectId,token)||selected?.pageId!==pageId||draft)return;
      if(result?.schema!=='forge.project-page-task-links/1'||
         result.projectId!==projectId||result.pageId!==pageId||
         !Array.isArray(result.links)||result.links.some(x=>
           x.pageId!==pageId||typeof x.taskId!=='string'))
        throw Error('forge_page_task_links_unverified');
      links=result.links;linksTruncated=result.hasMore===true;linksError='';
    }catch{
      if(!alive(projectId,token)||selected?.pageId!==pageId||draft)return;
      linksError='Referências de Tasks indisponíveis ou não verificadas.';
    }
    redraw();
  }
  async function openPage(pageId){
    const projectId=scope,token=++generation;
    if(!active||!projectId||draft)return;
    try{
      const next=await invoke('project_page_read',{projectId,pageId});
      if(!alive(projectId,token)||draft)return;
      if(next?.schema!==PAGE_SCHEMA||next.projectId!==projectId||
         next.pageId!==pageId||typeof next.content!=='string')
        throw Error('forge_page_unverified');
      selected=next;message='';links=null;linksError='';linksTruncated=false;
      void refreshPageLinks(projectId,pageId,token);
    }catch{
      if(!alive(projectId,token))return;
      message='Não foi possível reler a Page com identidade confirmada.';
    }
    if(alive(projectId,token))redraw();
  }
  async function savePage(){
    const current=draft,projectId=scope,token=++generation;
    if(!active||!current||busy||outcomeUncertain||current.projectId!==projectId)return;
    let input;
    try{input=forgePageInput(current.title,current.content);}
    catch{message='Título inválido ou conteúdo acima de 64 KiB UTF-8.';redraw();return;}
    const update=Boolean(current.pageId);
    const method=update?'project_page_update':'project_page_create';
    const payload={requestId:crypto.randomUUID(),projectId,...input,...(!update&&current.kind==='spec'?{kind:'spec'}:{}),
      ...(update?{pageId:current.pageId,expectedRevision:current.expectedRevision}:{})};
    busy=true;message='';redraw();
    try{
      // Exactly ONE mutation. On timeout/uncertain reply, do not retry.
      const receipt=await invoke(method,payload);
      if(receipt?.status!=='succeeded'||!receipt.result?.pageId)
        throw Error('forge_page_effect_unconfirmed');
      const proof=await invoke('project_page_read',
        {projectId,pageId:receipt.result.pageId});
      if(!forgePageReadback(receipt,proof,{projectId,...input}))
        throw Error('forge_page_readback_unconfirmed');
      if(!alive(projectId,token)||draft!==current)return;
      draft=null;selected=proof;error='';outcomeUncertain=false;
      links=null;linksError='';linksTruncated=false;
      void refreshPageLinks(projectId,proof.pageId,token);
      message='Page salva e relida · revisão '+proof.revision+'.';
    }catch{
      if(!alive(projectId,token)||draft!==current)return;
      let conflict=false;
      if(update){
        const remote=await invoke('project_page_read',
          {projectId,pageId:current.pageId}).catch(()=>null);
        conflict=remote?.schema===PAGE_SCHEMA&&remote.projectId===projectId&&
          remote.revision!==current.expectedRevision;
      }
      outcomeUncertain=true;
      message=conflict
        ?'Conflito: outra conversa alterou esta revisão. Seu rascunho foi preservado; confira a versão atual.'
        :'Gravação não confirmada. Seu rascunho foi preservado. Consulte o Forge antes de tentar outra vez.';
    }finally{
      busy=false;
      if(alive(projectId,token))redraw();
    }
  }
  async function poll(){
    if(!active||document.hidden||draft||busy||loadingMore||pollBusy||!scope||
       document.activeElement?.id==='forgePagesSearchInput')return;
    const projectId=scope,token=generation;
    pollBusy=true;
    try{
      if(selected){
        const pageId=selected.pageId;
        const next=await invoke('project_page_read',{projectId,pageId});
        if(!alive(projectId,token)||draft||selected?.pageId!==pageId)return;
        if(next?.schema===PAGE_SCHEMA&&next.projectId===projectId&&
           next.pageId===pageId&&(next.revision!==selected.revision||
             next.sha256!==selected.sha256)){
          selected=next;message='Atualizada por outra conversa';redraw();
        }
      }else{
        const query=searchTerm;
        const result=await invoke('project_pages_list',{projectId,query,limit:25});
        if(!alive(projectId,token)||draft||selected||searchTerm!==query)return;
        if(!validPageList(result,projectId,query))return;
        if(!pages||listSignature(pages.slice(0,25))!==listSignature(result.pages)){
          pages=result.pages;truncated=result.hasMore===true;
          nextCursor=result.nextCursor??null;redraw();
        }
      }
    }catch{/* Preserve last verified data on transient disconnection. */}
    finally{pollBusy=false;}
  }
  function enter(){
    const projectId=getProjectId();
    if(!projectId)return;
    active=true;
    if(scope!==projectId){
      scope=projectId;pages=null;selected=null;draft=null;
      links=null;linksError='';linksTruncated=false;
      searchTerm='';searchDraft='';nextCursor=null;loadingMore=false;
      error='';message='';truncated=false;outcomeUncertain=false;
    }
    if(pollTimer===null)pollTimer=setInterval(()=>{void poll();},12000);
    void refreshList();
  }
  function leave(){
    if(busy)return false;
    if(draft?.dirty&&!window.confirm('Descartar alterações não salvas desta Page?'))
      return false;
    active=false;++generation;
    draft=null;message='';outcomeUncertain=false;
    if(pollTimer!==null){clearInterval(pollTimer);pollTimer=null;}
    return true;
  }
  // A verified MCP presentation may open an existing Page, but never
  // override an unsaved human draft or create/edit content by itself.
  async function presentPage(pageId){
    if(!active||!scope||draft||busy||outcomeUncertain)return false;
    await openPage(pageId);
    return selected?.pageId===pageId;
  }
  return Object.freeze({render,enter,leave,presentPage,refresh:poll});
}
