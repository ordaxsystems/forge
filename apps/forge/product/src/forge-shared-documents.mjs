import {createHash} from 'node:crypto';

// One shared document in the canonical Forge SQLite; MCP and the renderer
// address the same Task/repository/path. This is a draft, never a filesystem
// writer or a second execution/command ledger.
const HASH=/^[a-f0-9]{64}$/;
const HEAD=/^[a-f0-9]{40}$/;
const REPO=/^[a-z0-9][a-z0-9-]*\/[a-z0-9_.-]+$/;
const MAX_BYTES=65536;
const sha=text=>createHash('sha256').update(text,'utf8').digest('hex');
function identity(input){
  if(!input||typeof input.projectId!=='string'||
     typeof input.taskId!=='string'||!REPO.test(input.repository||'')||
     typeof input.path!=='string'||input.path.length<1||input.path.length>240)
    throw Error('forge_document_scope_invalid');
  return sha([input.projectId,input.taskId,input.repository,input.path].join('\0'));
}
function shape(row){
  if(!row)return null;
  return {schema:'forge.shared-document/1',documentId:row.id,
    projectId:row.project_id,taskId:row.task_id,
    repository:row.repository,path:row.path,revision:row.revision,
    savedRevision:row.saved_revision,content:row.content,
    baseSha256:row.base_sha256,gitHeadSha:row.git_head_sha,
    dirty:row.revision!==row.saved_revision,
    updatedAt:row.updated_at,source:'canonical_forge_sqlite',
    filesystemEffectVerified:false};
}
function completeCodePoint(text,position){
  if(position<=0||position>=text.length)return true;
  const left=text.charCodeAt(position-1),right=text.charCodeAt(position);
  return !(left>=0xd800&&left<=0xdbff&&right>=0xdc00&&right<=0xdfff);
}
export class ForgeSharedDocuments {
  constructor(store){
    if(!store?.db)throw Error('forge_document_store_required');
    this.store=store;this.db=store.db;
    this.db.exec([
      'CREATE TABLE IF NOT EXISTS forge_shared_documents (',
      ' id TEXT PRIMARY KEY,project_id TEXT NOT NULL REFERENCES lab_projects(id) ON DELETE CASCADE,',
      ' task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,',
      ' repository TEXT NOT NULL,path TEXT NOT NULL,content TEXT NOT NULL,',
      ' base_sha256 TEXT NOT NULL,git_head_sha TEXT NOT NULL,',
      ' revision INTEGER NOT NULL CHECK(revision>=0),',
      ' saved_revision INTEGER NOT NULL CHECK(saved_revision>=0),',
      ' updated_at TEXT NOT NULL,UNIQUE(project_id,task_id,repository,path));',
      'CREATE INDEX IF NOT EXISTS forge_shared_documents_task ON forge_shared_documents(project_id,task_id);',
      'CREATE TABLE IF NOT EXISTS forge_shared_document_events (',
      ' document_id TEXT NOT NULL REFERENCES forge_shared_documents(id) ON DELETE CASCADE,',
      ' revision INTEGER NOT NULL,operation TEXT NOT NULL,',
      ' start_offset INTEGER,end_offset INTEGER,',
      ' added_text TEXT,updated_at TEXT NOT NULL,',
      ' PRIMARY KEY(document_id,revision));'
    ].join('\n'));
  }
  row(input){
    return this.db.prepare('SELECT * FROM forge_shared_documents WHERE id=? AND project_id=? AND task_id=? AND repository=? AND path=?')
      .get(identity(input),input.projectId,input.taskId,input.repository,input.path);
  }
  snapshot(input){
    return shape(this.row(input));
  }
  list(projectId){
    const rows=this.db.prepare('SELECT id,task_id AS taskId,repository,path,revision,saved_revision AS savedRevision,updated_at AS updatedAt FROM forge_shared_documents WHERE project_id=? ORDER BY updated_at DESC,id LIMIT 100').all(projectId);
    return {schema:'forge.shared-document-list/1',projectId,documents:rows.map(row=>({
      ...row,dirty:row.revision!==row.savedRevision
    })),source:'canonical_forge_sqlite',filesystemEffectVerified:false};
  }
  open(input,source){
    const id=identity(input);
    if(!source||source.repository!==input.repository||source.path!==input.path||
       typeof source.content!=='string'||!HASH.test(source.sha256||'')||
       !HEAD.test(source.gitHeadSha||'')||source.ownerGrantVerified!==true||
       source.source!=='forge_native_owner_read_port'||
       sha(source.content)!==source.sha256)
      throw Error('forge_document_source_not_verified');
    if(Buffer.byteLength(source.content,'utf8')>MAX_BYTES)
      throw Error('forge_document_size_limit');
    const old=this.row(input),now=this.store.now();
    if(!old) {
      this.db.prepare('INSERT INTO forge_shared_documents (id,project_id,task_id,repository,path,content,base_sha256,git_head_sha,revision,saved_revision,updated_at) VALUES(?,?,?,?,?,?,?,?,0,0,?)')
        .run(id,input.projectId,input.taskId,input.repository,input.path,
          source.content,source.sha256,source.gitHeadSha,now);
      this.db.prepare('INSERT INTO forge_shared_document_events (document_id,revision,operation,updated_at) VALUES(?,0,?,?)')
        .run(id,'opened',now);
      this.store.event(input.taskId,'forge.document.opened',{documentId:id,
        projectId:input.projectId,path:input.path,revision:0,externalEffectVerified:false});
    }
    const result=this.snapshot(input);
    return {...result,sourceConflict:result.baseSha256!==source.sha256||
      result.gitHeadSha!==source.gitHeadSha,
      openedFromVerifiedRepository:!old};
  }
  apply(input){
    const row=this.row(input);
    if(!row)throw Error('forge_document_not_open');
    if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision!==row.revision)
      throw Error('forge_document_revision_conflict');
    const {start,end,text}=input;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||
       start<0||end<start||end>row.content.length||
       typeof text!=='string'||Buffer.byteLength(text,'utf8')>MAX_BYTES||
       !completeCodePoint(row.content,start)||!completeCodePoint(row.content,end))
      throw Error('forge_document_edit_invalid');
    const updated=row.content.slice(0,start)+text+row.content.slice(end);
    if(Buffer.byteLength(updated,'utf8')>MAX_BYTES)throw Error('forge_document_size_limit');
    if(updated===row.content)throw Error('forge_document_noop');
    const revision=row.revision+1,now=this.store.now();
    const changed=this.db.prepare('UPDATE forge_shared_documents SET content=?,revision=?,updated_at=? WHERE id=? AND revision=?')
      .run(updated,revision,now,row.id,row.revision).changes;
    if(changed!==1)throw Error('forge_document_revision_conflict');
    this.db.prepare('INSERT INTO forge_shared_document_events (document_id,revision,operation,start_offset,end_offset,added_text,updated_at) VALUES(?,?,?,?,?,?,?)')
      .run(row.id,revision,'splice',start,end,text,now);
    this.store.event(input.taskId,'forge.document.edited',{
      documentId:row.id,projectId:input.projectId,path:input.path,
      revision,bytes:Buffer.byteLength(updated,'utf8'),externalEffectVerified:false});
    return this.snapshot(input);
  }
  events(input){
    const row=this.row(input);
    if(!row)throw Error('forge_document_not_open');
    const after=input.afterRevision??-1;
    if(!Number.isSafeInteger(after)||after< -1||after>row.revision)
      throw Error('forge_document_cursor_invalid');
    const rows=this.db.prepare('SELECT revision,operation,start_offset AS start,end_offset AS end,added_text AS text,updated_at AS updatedAt FROM forge_shared_document_events WHERE document_id=? AND revision>? ORDER BY revision LIMIT 101')
      .all(row.id,after);
    return {schema:'forge.shared-document-events/1',documentId:row.id,
      afterRevision:after,headRevision:row.revision,events:rows.slice(0,100),
      hasMore:rows.length>100,source:'canonical_forge_sqlite'};
  }
  markRemoved(input,expectedRevision,proof){
    const row=this.row(input);
    const result=proof?.result;
    if(proof?.status!=='succeeded'||result?.verified!==true||
       result?.externalEffectVerified!==true||result?.absent!==true||
       (input.destination===undefined?result?.verification!=='absence_readback':
         result?.verification!=='move_readback'||result?.destination!==input.destination||result?.sha256!==result?.previousSha256)||result?.repository!==input.repository||
       result?.path!==input.path||result?.taskId!==input.taskId||result?.projectId!==input.projectId)
      throw Error('forge_document_remove_unverified');
    // The canonical event survives removal of the draft and its edit rows.
    // An old successful command must never remove a subsequently reopened draft.
    const reconciled=this.db.prepare(`SELECT 1 FROM events WHERE task_id=?
      AND kind='forge.document.removed' AND json_extract(payload,'$.commandId')=? LIMIT 1`)
      .get(input.taskId,proof.commandId);
    if(reconciled)return {removed:true,alreadyReconciled:true,documentRetained:Boolean(row)};
    if(!row)return {removed:true,alreadyReconciled:true};
    if(row.revision!==expectedRevision||row.revision!==row.saved_revision)
      return {removed:true,documentRetained:true,revisionConflict:true};
    if(result.previousSha256!==row.base_sha256||result.gitHeadSha!==row.git_head_sha)
      throw Error('forge_document_remove_unverified');
    this.db.prepare('DELETE FROM forge_shared_documents WHERE id=? AND revision=?').run(row.id,expectedRevision);
    this.store.event(input.taskId,'forge.document.removed',{
      documentId:row.id,projectId:input.projectId,path:input.path,
      revision:expectedRevision,commandId:proof.commandId,externalEffectVerified:true});
    return {removed:true,documentRetained:false};
  }
  markSaved(input,expectedRevision,proof){
    const row=this.row(input);
    if(!row)throw Error('forge_document_not_open');
    if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||
       expectedRevision>row.revision)throw Error('forge_document_revision_conflict');
    if(proof?.status!=='succeeded'||proof.result?.verified!==true||
       proof.result?.externalEffectVerified!==true||
       proof.result?.repository!==row.repository||
       proof.result?.path!==row.path||
       !HASH.test(proof.result?.sha256||''))
      throw Error('forge_document_save_unverified');
    const now=this.store.now();
    // A later concurrent edit stays dirty; never mark unsaved text as saved.
    const saved=Math.max(row.saved_revision,expectedRevision);
    this.db.prepare('UPDATE forge_shared_documents SET base_sha256=?,saved_revision=?,updated_at=? WHERE id=?')
      .run(proof.result.sha256,saved,now,row.id);
    this.store.event(input.taskId,'forge.document.saved',{
      documentId:row.id,projectId:input.projectId,path:row.path,
      savedRevision:saved,currentRevision:row.revision,
      sha256:proof.result.sha256,externalEffectVerified:true});
    return this.snapshot(input);
  }
}
