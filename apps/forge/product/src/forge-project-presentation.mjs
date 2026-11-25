// One project-scoped presentation cursor, stored in the canonical Forge SQLite.
// This is a request to show existing knowledge/work; it is never a provider,
// Task, repository, OS-window or physical file operation.
const VIEWS=new Set(['overview','workbench','pages','tasks','memory','evidence','history','preview']);
const SCHEMA='forge.project-presentation/1';
export class ForgeProjectPresentation {
  constructor(store){
    if(!store?.db)throw Error('forge_presentation_store_required');
    this.store=store;this.db=store.db;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS forge_project_presentation (
        project_id TEXT PRIMARY KEY REFERENCES lab_projects(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL CHECK(revision>=1),
        view TEXT NOT NULL,
        page_id TEXT REFERENCES forge_project_pages(id) ON DELETE SET NULL,
        task_id TEXT REFERENCES tasks(id) ON DELETE SET NULL,
        updated_at TEXT NOT NULL
      );
    `);
  }
  get({projectId}){
    const row=this.db.prepare(`SELECT revision,view,page_id AS pageId,
      task_id AS taskId,updated_at AS updatedAt
      FROM forge_project_presentation WHERE project_id=?`).get(projectId);
    return {schema:SCHEMA,projectId,revision:row?.revision??0,
      view:row?.view??null,pageId:row?.pageId??null,taskId:row?.taskId??null,
      updatedAt:row?.updatedAt??null,source:'canonical_forge_sqlite',
      presentationOnly:true,taskLeaseGranted:false,executionVerified:false,
      foregroundFocusChanged:false};
  }
  set({projectId,view,pageId=null,taskId=null}){
    if(!VIEWS.has(view))throw Error('forge_presentation_view_invalid');
    if(pageId!==null){
      if(view!=='pages')throw Error('forge_presentation_page_view_required');
      const page=this.db.prepare('SELECT 1 FROM forge_project_pages WHERE id=? AND project_id=?')
        .get(pageId,projectId);
      if(!page)throw Error('forge_presentation_page_scope_invalid');
    }
    if(taskId!==null){
      if(!['workbench','tasks','preview'].includes(view)||pageId!==null)
        throw Error('forge_presentation_task_view_required');
      const work=this.db.prepare(`SELECT 1 FROM lab_task_bindings b
        JOIN tasks t ON t.id=b.task_id
        WHERE b.project_id=? AND b.task_id=? AND b.kind='work'
          AND t.workspace_session_id=?`).get(projectId,taskId,this.store.getWorkspaceSession().id);
      if(!work)throw Error('forge_presentation_task_scope_invalid');
    }
    const old=this.get({projectId});
    if(old.revision>=Number.MAX_SAFE_INTEGER)throw Error('forge_presentation_revision_exhausted');
    const revision=old.revision+1,now=this.store.now();
    this.db.prepare(`INSERT INTO forge_project_presentation
      (project_id,revision,view,page_id,task_id,updated_at)
      VALUES(?,?,?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET
      revision=excluded.revision,view=excluded.view,page_id=excluded.page_id,
      task_id=excluded.task_id,updated_at=excluded.updated_at`)
      .run(projectId,revision,view,pageId,taskId,now);
    return this.get({projectId});
  }
}
