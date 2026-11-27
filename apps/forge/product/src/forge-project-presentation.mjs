// One project-scoped presentation cursor, stored in the canonical Forge SQLite.
// This is a request to show existing knowledge/work; it is never a provider,
// Task, repository, OS-window or physical file operation.
import {isForgeCanvasRoute} from './forge-canvas-route.mjs';
const VIEWS=new Set(['overview','workbench','pages','tasks','memory','evidence','history','preview']);
const SCHEMA='forge.project-presentation/1';
export function readForgeProjectPresentation(db,projectId){
    const hasTable=Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='forge_project_presentation'").get());
    const row=hasTable?db.prepare(`SELECT revision,view,page_id AS pageId,
      task_id AS taskId,preview_path AS previewPath,updated_at AS updatedAt
      FROM forge_project_presentation WHERE project_id=?`).get(projectId):null;
    return {schema:SCHEMA,projectId,revision:row?.revision??0,
      view:row?.view??null,pageId:row?.pageId??null,taskId:row?.taskId??null,
      previewPath:row?.previewPath??null,updatedAt:row?.updatedAt??null,source:'canonical_forge_sqlite',
      presentationOnly:true,taskLeaseGranted:false,executionVerified:false,
      foregroundFocusChanged:false};
  }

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
        preview_path TEXT,
        updated_at TEXT NOT NULL
      );
    `);
    if(!this.db.prepare('PRAGMA table_info(forge_project_presentation)').all().some(c=>c.name==='preview_path'))
      this.db.exec('ALTER TABLE forge_project_presentation ADD COLUMN preview_path TEXT');
  }
  get({projectId}){return readForgeProjectPresentation(this.db,projectId);}
  set({projectId,view,pageId=null,taskId=null,previewPath=null}){
    if(!VIEWS.has(view))throw Error('forge_presentation_view_invalid');
    if(previewPath!==null&&(view!=='preview'||!isForgeCanvasRoute(previewPath)))
      throw Error('forge_canvas_route_invalid');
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
      (project_id,revision,view,page_id,task_id,preview_path,updated_at)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT(project_id) DO UPDATE SET
      revision=excluded.revision,view=excluded.view,page_id=excluded.page_id,
      task_id=excluded.task_id,preview_path=excluded.preview_path,updated_at=excluded.updated_at`)
      .run(projectId,revision,view,pageId,taskId,previewPath,now);
    return this.get({projectId});
  }
}
