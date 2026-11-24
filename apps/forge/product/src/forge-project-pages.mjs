import {randomUUID,createHash} from 'node:crypto';

// Project is the existing Forge Space authority. Pages live in the SAME
// canonical SQLite as Projects, Tasks, claims and command receipts.
// Pages hold knowledge, not a mirror of repository files or Task drafts.
const sha256 = value => createHash('sha256').update(value,'utf8').digest('hex');
const projectPattern = /^[A-Za-z0-9_-]{1,180}$/;
const pagePattern = /^page_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_CONTENT_BYTES=65536;
const MAX_TITLE_LENGTH=180;

function requireProjectId(projectId) {
  if(typeof projectId!=='string'||!projectPattern.test(projectId))
    throw Error('forge_page_project_invalid');
}
function requirePageId(pageId) {
  if(typeof pageId!=='string'||!pagePattern.test(pageId))
    throw Error('forge_page_id_invalid');
}
function requireTitle(title) {
  if(typeof title!=='string'||title.trim()!==title||!title||
     [...title].length>MAX_TITLE_LENGTH||/[\r\n\u0000-\u001f\u007f]/u.test(title))
    throw Error('forge_page_title_invalid');
}
function requireContent(content) {
  if(typeof content!=='string'||Buffer.byteLength(content,'utf8')>MAX_CONTENT_BYTES)
    throw Error('forge_page_content_invalid');
}
function view(row,{includeContent=true}={}) {
  if(!row)return null;
  return {schema:'forge.project-page/1',pageId:row.id,projectId:row.project_id,
    title:row.title,revision:row.revision,sha256:row.sha256,
    createdAt:row.created_at,updatedAt:row.updated_at,
    ...(includeContent?{content:row.content}:{}),
    source:'canonical_forge_sqlite',repositoryEffectVerified:false};
}

export class ForgeProjectPages {
  constructor(store){
    if(!store?.db)throw Error('forge_page_store_required');
    this.store=store;this.db=store.db;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS forge_project_pages (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES lab_projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        revision INTEGER NOT NULL CHECK(revision>=1),
        sha256 TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(project_id,id)
      );
      CREATE INDEX IF NOT EXISTS forge_project_pages_project
        ON forge_project_pages(project_id,updated_at DESC,id);
      CREATE TABLE IF NOT EXISTS forge_project_page_revisions (
        page_id TEXT NOT NULL REFERENCES forge_project_pages(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL CHECK(revision>=1),
        title TEXT NOT NULL,
        content_sha256 TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY(page_id,revision)
      );
      CREATE TABLE IF NOT EXISTS forge_project_page_task_links (
        project_id TEXT NOT NULL REFERENCES lab_projects(id) ON DELETE CASCADE,
        page_id TEXT NOT NULL REFERENCES forge_project_pages(id) ON DELETE CASCADE,
        task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        PRIMARY KEY(page_id,task_id)
      );
      CREATE INDEX IF NOT EXISTS forge_project_page_task_links_task
        ON forge_project_page_task_links(project_id,task_id,created_at DESC);
    `);
  }
  project(projectId){
    requireProjectId(projectId);
    if(!this.db.prepare('SELECT 1 FROM lab_projects WHERE id=?').get(projectId))
      throw Error('forge_page_project_unavailable');
  }
  row(projectId,pageId){
    requireProjectId(projectId);requirePageId(pageId);
    return this.db.prepare('SELECT * FROM forge_project_pages WHERE project_id=? AND id=?')
      .get(projectId,pageId);
  }
  list({projectId}){
    this.project(projectId);
    const rows=this.db.prepare(`SELECT * FROM forge_project_pages
      WHERE project_id=? ORDER BY updated_at DESC,id LIMIT 101`).all(projectId);
    return {schema:'forge.project-page-list/1',projectId,
      pages:rows.slice(0,100).map(row=>view(row,{includeContent:false})),
      hasMore:rows.length>100,source:'canonical_forge_sqlite'};
  }
  read({projectId,pageId}){
    this.project(projectId);
    const result=view(this.row(projectId,pageId));
    if(!result)throw Error('forge_page_unavailable');
    return result;
  }
  revisions({projectId,pageId}){
    this.read({projectId,pageId});
    const rows=this.db.prepare(`SELECT revision,title,content_sha256 AS sha256,
      updated_at AS updatedAt FROM forge_project_page_revisions
      WHERE page_id=? ORDER BY revision DESC LIMIT 101`).all(pageId);
    return {schema:'forge.project-page-revisions/1',projectId,pageId,
      revisions:rows.slice(0,100),hasMore:rows.length>100,
      source:'canonical_forge_sqlite'};
  }
  create({projectId,title,content=''}){
    this.project(projectId);requireTitle(title);requireContent(content);
    const pageId='page_'+randomUUID(),now=this.store.now(),hash=sha256(content);
    this.db.prepare(`INSERT INTO forge_project_pages
      (id,project_id,title,content,revision,sha256,created_at,updated_at)
      VALUES(?,?,?,?,1,?,?,?)`).run(pageId,projectId,title,content,hash,now,now);
    this.db.prepare(`INSERT INTO forge_project_page_revisions
      (page_id,revision,title,content_sha256,updated_at) VALUES(?,1,?,?,?)`)
      .run(pageId,title,hash,now);
    return this.read({projectId,pageId});
  }
  update({projectId,pageId,expectedRevision,title,content}){
    this.project(projectId);
    const old=this.row(projectId,pageId);
    if(!old)throw Error('forge_page_unavailable');
    if(!Number.isSafeInteger(expectedRevision)||expectedRevision<1||
       expectedRevision!==old.revision)throw Error('forge_page_revision_conflict');
    if(title===undefined&&content===undefined)throw Error('forge_page_no_change');
    const nextTitle=title===undefined?old.title:title;
    const nextContent=content===undefined?old.content:content;
    requireTitle(nextTitle);requireContent(nextContent);
    if(nextTitle===old.title&&nextContent===old.content)throw Error('forge_page_no_change');
    const revision=old.revision+1,now=this.store.now(),hash=sha256(nextContent);
    const updated=this.db.prepare(`UPDATE forge_project_pages
      SET title=?,content=?,sha256=?,revision=?,updated_at=?
      WHERE project_id=? AND id=? AND revision=?`)
      .run(nextTitle,nextContent,hash,revision,now,projectId,pageId,old.revision).changes;
    if(updated!==1)throw Error('forge_page_revision_conflict');
    this.db.prepare(`INSERT INTO forge_project_page_revisions
      (page_id,revision,title,content_sha256,updated_at) VALUES(?,?,?,?,?)`)
      .run(pageId,revision,nextTitle,hash,now);
    return this.read({projectId,pageId});
  }
  // Links are references to an existing Forge Work, not a copy of its
  // conversation, its claim lease, or evidence of repository changes.
  task(projectId,taskId){
    requireProjectId(projectId);
    if(typeof taskId!=='string'||!projectPattern.test(taskId))
      throw Error('forge_page_task_id_invalid');
    const found=this.db.prepare(`SELECT t.id,t.title FROM tasks t
      JOIN lab_task_bindings b ON b.task_id=t.id
      JOIN lab_projects p ON p.id=b.project_id
      WHERE t.id=? AND b.project_id=? AND b.kind='work'
        AND t.workspace_session_id=p.workspace_session_id`).get(taskId,projectId);
    if(!found)throw Error('forge_page_task_unavailable');
    return found;
  }
  taskLinks({projectId,pageId,taskId}){
    this.project(projectId);
    if(Boolean(pageId)===Boolean(taskId))
      throw Error('forge_page_link_selector_required');
    if(pageId&&!this.row(projectId,pageId))throw Error('forge_page_unavailable');
    if(taskId)this.task(projectId,taskId);
    const where=pageId?'l.page_id=?':'l.task_id=?';
    const sql=`SELECT l.page_id AS pageId,l.task_id AS taskId,
        t.title AS taskTitle,l.created_at AS linkedAt
      FROM forge_project_page_task_links l
      JOIN tasks t ON t.id=l.task_id
      JOIN lab_task_bindings b ON b.task_id=t.id
      WHERE l.project_id=? AND b.project_id=l.project_id
        AND b.kind='work' AND ${where}
      ORDER BY l.created_at DESC,l.page_id,l.task_id LIMIT 101`;
    const rows=this.db.prepare(sql).all(projectId,pageId||taskId);
    return {schema:'forge.project-page-task-links/1',projectId,
      ...(pageId?{pageId}:{taskId}),
      links:rows.slice(0,100),hasMore:rows.length>100,
      source:'canonical_forge_sqlite',taskExecutionVerified:false};
  }
  setTaskLink({projectId,pageId,taskId,linked}){
    this.project(projectId);
    if(!this.row(projectId,pageId))throw Error('forge_page_unavailable');
    this.task(projectId,taskId);
    if(typeof linked!=='boolean')throw Error('forge_page_link_state_invalid');
    const now=this.store.now();
    const changes=linked
      ?this.db.prepare(`INSERT OR IGNORE INTO forge_project_page_task_links
        (project_id,page_id,task_id,created_at) VALUES(?,?,?,?)`)
        .run(projectId,pageId,taskId,now).changes
      :this.db.prepare(`DELETE FROM forge_project_page_task_links
        WHERE project_id=? AND page_id=? AND task_id=?`)
        .run(projectId,pageId,taskId).changes;
    const row=this.db.prepare(`SELECT created_at AS linkedAt FROM forge_project_page_task_links
      WHERE project_id=? AND page_id=? AND task_id=?`).get(projectId,pageId,taskId);
    if(Boolean(row)!==linked)throw Error('forge_page_link_state_unverified');
    return {schema:'forge.project-page-task-link/1',projectId,pageId,taskId,
      linked,unchanged:changes===0,linkedAt:row?.linkedAt??null,
      source:'canonical_forge_sqlite',taskExecutionVerified:false};
  }
}
