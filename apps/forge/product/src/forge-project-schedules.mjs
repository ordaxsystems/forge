import {randomUUID} from 'node:crypto';

// Project-scoped reminders live in the SAME canonical SQLite as Projects,
// Tasks, Pages, claims and command receipts. A schedule is not a Task, a
// provider Run or a second queue: it is a dated project note that the Host
// sweeper fires exactly once when due.
const projectPattern = /^[A-Za-z0-9_-]{1,180}$/;
const schedulePattern = /^schedule_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_TITLE_LENGTH = 180;
const MAX_NOTES_LENGTH = 2000;
const MAX_LIST_LIMIT = 100;
const STATUSES = new Set(['pending','notified']);
const DEFAULT_SWEEP_INTERVAL_MS = 30_000;

function requireProjectId(projectId) {
  if(typeof projectId!=='string'||!projectPattern.test(projectId))
    throw Error('forge_schedule_project_invalid');
}
function requireScheduleId(scheduleId) {
  if(typeof scheduleId!=='string'||!schedulePattern.test(scheduleId))
    throw Error('forge_schedule_id_invalid');
}
function requireTitle(title) {
  if(typeof title!=='string'||title.trim()!==title||!title||
     [...title].length>MAX_TITLE_LENGTH||/[\r\n\u0000-\u001f\u007f]/u.test(title))
    throw Error('forge_schedule_title_invalid');
}
function requireNotes(notes) {
  if(typeof notes!=='string'||notes.includes('\0')||notes.length>MAX_NOTES_LENGTH)
    throw Error('forge_schedule_notes_invalid');
}
function requireDueAt(dueAt) {
  if(!Number.isSafeInteger(dueAt)||dueAt<1)
    throw Error('forge_schedule_due_invalid');
}
function view(row) {
  if(!row)return null;
  return {schema:'forge.project-schedule/1',scheduleId:row.id,projectId:row.project_id,
    title:row.title,notes:row.notes,dueAt:row.due_at,status:row.status,
    createdAt:row.created_at,updatedAt:row.updated_at,
    notifiedAt:row.notified_at,source:'canonical_forge_sqlite'};
}
function notificationView(row) {
  return {schema:'forge.schedule-notification/1',notificationId:row.id,
    scheduleId:row.schedule_id,projectId:row.project_id,title:row.title,
    dueAt:row.due_at,firedAt:row.fired_at,source:'canonical_forge_sqlite'};
}

export class ForgeProjectSchedules {
  constructor(store){
    if(!store?.db)throw Error('forge_schedule_store_required');
    this.store=store;this.db=store.db;
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS forge_project_schedules (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL REFERENCES lab_projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        due_at INTEGER NOT NULL CHECK(due_at>=1),
        status TEXT NOT NULL CHECK(status IN ('pending','notified')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        notified_at TEXT,
        UNIQUE(project_id,id)
      );
      CREATE INDEX IF NOT EXISTS forge_project_schedules_due
        ON forge_project_schedules(status,due_at,id);
      CREATE INDEX IF NOT EXISTS forge_project_schedules_project
        ON forge_project_schedules(project_id,created_at DESC,id);
      CREATE TABLE IF NOT EXISTS forge_schedule_notifications (
        id TEXT PRIMARY KEY,
        schedule_id TEXT NOT NULL REFERENCES forge_project_schedules(id) ON DELETE CASCADE,
        project_id TEXT NOT NULL REFERENCES lab_projects(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        due_at INTEGER NOT NULL CHECK(due_at>=1),
        fired_at TEXT NOT NULL,
        UNIQUE(schedule_id)
      );
      CREATE INDEX IF NOT EXISTS forge_schedule_notifications_project
        ON forge_schedule_notifications(project_id,fired_at DESC,id);
    `);
  }
  project(projectId){
    requireProjectId(projectId);
    if(!this.db.prepare('SELECT 1 FROM lab_projects WHERE id=?').get(projectId))
      throw Error('forge_schedule_project_unavailable');
  }
  row(projectId,scheduleId){
    requireProjectId(projectId);requireScheduleId(scheduleId);
    return this.db.prepare('SELECT * FROM forge_project_schedules WHERE project_id=? AND id=?')
      .get(projectId,scheduleId);
  }
  create({projectId,title,dueAt,notes=''}){
    this.project(projectId);requireTitle(title);requireDueAt(dueAt);requireNotes(notes);
    const scheduleId='schedule_'+randomUUID(),now=this.store.now();
    this.db.prepare(`INSERT INTO forge_project_schedules
      (id,project_id,title,notes,due_at,status,created_at,updated_at,notified_at)
      VALUES(?,?,?,?,?,'pending',?,?,NULL)`)
      .run(scheduleId,projectId,title,notes,dueAt,now,now);
    return this.read({projectId,scheduleId});
  }
  read({projectId,scheduleId}){
    const result=view(this.row(projectId,scheduleId));
    if(!result)throw Error('forge_schedule_unavailable');
    return result;
  }
  list({projectId,status,limit=100}){
    this.project(projectId);
    if(status!==undefined&&!STATUSES.has(status))
      throw Error('forge_schedule_status_invalid');
    if(!Number.isSafeInteger(limit)||limit<1||limit>MAX_LIST_LIMIT)
      throw Error('forge_schedule_limit_invalid');
    const rows=status===undefined
      ?this.db.prepare(`SELECT * FROM forge_project_schedules WHERE project_id=?
          ORDER BY due_at ASC,id ASC LIMIT ?`).all(projectId,limit)
      :this.db.prepare(`SELECT * FROM forge_project_schedules WHERE project_id=? AND status=?
          ORDER BY due_at ASC,id ASC LIMIT ?`).all(projectId,status,limit);
    return {schema:'forge.project-schedule-list/1',projectId,
      ...(status===undefined?{}:{status}),limit,
      schedules:rows.map(row=>view(row)),source:'canonical_forge_sqlite'};
  }
  delete({projectId,scheduleId}){
    this.project(projectId);
    const old=this.row(projectId,scheduleId);
    if(!old)throw Error('forge_schedule_unavailable');
    const changes=this.db.prepare(`DELETE FROM forge_project_schedules
      WHERE project_id=? AND id=?`).run(projectId,scheduleId).changes;
    if(changes!==1)throw Error('forge_schedule_delete_unverified');
    return {schema:'forge.project-schedule-delete/1',projectId,scheduleId,
      title:old.title,dueAt:old.due_at,status:old.status,deleted:true,
      source:'canonical_forge_sqlite'};
  }
  // Fire every pending schedule whose due time has passed. The status flip,
  // the notification receipt and the activity event commit in one
  // transaction, so a crash or a second Host sweep can never fire the same
  // reminder twice.
  sweepDue({nowMs=Date.now()}={}){
    if(!Number.isSafeInteger(nowMs)||nowMs<1)throw Error('forge_schedule_sweep_time_invalid');
    const due=this.db.prepare(`SELECT * FROM forge_project_schedules
      WHERE status='pending' AND due_at<=? ORDER BY due_at ASC,id ASC LIMIT 100`)
      .all(nowMs);
    const firedAt=this.store.now();
    const fired=[];
    if(!due.length)return {schema:'forge.schedule-sweep/1',firedAt,fired};
    const outer=this.db.inTransaction;
    if(!outer)this.db.exec('BEGIN IMMEDIATE');
    try{
      const mark=this.db.prepare(`UPDATE forge_project_schedules
        SET status='notified',notified_at=?,updated_at=? WHERE id=? AND status='pending'`);
      const insert=this.db.prepare(`INSERT INTO forge_schedule_notifications
        (id,schedule_id,project_id,title,due_at,fired_at) VALUES(?,?,?,?,?,?)`);
      for(const row of due){
        if(mark.run(firedAt,firedAt,row.id).changes!==1)continue;
        const notificationId='notification_'+randomUUID();
        insert.run(notificationId,row.id,row.project_id,row.title,row.due_at,firedAt);
        fired.push(notificationView({id:notificationId,schedule_id:row.id,
          project_id:row.project_id,title:row.title,due_at:row.due_at,fired_at:firedAt}));
        this.notifyProject(row.project_id,row,firedAt);
      }
      if(!outer)this.db.exec('COMMIT');
    }catch(error){
      if(!outer)this.db.exec('ROLLBACK');
      throw error;
    }
    return {schema:'forge.schedule-sweep/1',firedAt,fired};
  }
  // A due reminder is visible in the existing project activity timeline: one
  // canonical event on the project coordinator task, never a GPT wake, a
  // provider send or a second store. Projects without a coordinator task
  // still keep the durable notification receipt above.
  notifyProject(projectId,row,firedAt){
    const coordinator=this.db.prepare(`SELECT task_id FROM lab_task_bindings
      WHERE project_id=? AND kind='orchestrator' ORDER BY rowid ASC LIMIT 1`).get(projectId);
    if(!coordinator)return;
    this.store.event(coordinator.task_id,'forge.schedule.due',{
      scheduleId:row.id,projectId,title:row.title,dueAt:row.due_at,firedAt,
      source:'forge_schedule_sweeper'});
  }
}

// Host-side due timer. The interval never holds the Host process open
// (unref) and a sweep failure is logged, never thrown into the event loop.
// The caller supplies onNotify (the Host publish) so the renderer re-reads
// after a firing; the durable receipt is the notification table itself.
export function startForgeScheduleSweeper({schedules,intervalMs=DEFAULT_SWEEP_INTERVAL_MS,
  nowMs=()=>Date.now(),onNotify=()=>{}}={}){
  if(!schedules||typeof schedules.sweepDue!=='function')
    throw Error('forge_schedule_sweeper_schedules_required');
  if(!Number.isSafeInteger(intervalMs)||intervalMs<100||intervalMs>3_600_000)
    throw Error('forge_schedule_sweeper_interval_invalid');
  if(typeof nowMs!=='function'||typeof onNotify!=='function')
    throw Error('forge_schedule_sweeper_ports_required');
  let stopped=false;
  const sweepOnce=()=>{
    if(stopped)return {schema:'forge.schedule-sweep/1',firedAt:null,fired:[],stopped:true};
    let result;
    try{
      result=schedules.sweepDue({nowMs:nowMs()});
    }catch(error){
      process.stderr.write('FORGE_SCHEDULE_SWEEP_FAILED='+
        String(error?.message||error).replace(/[^\w .:'()-]/g,'_').slice(0,200)+'\n');
      return {schema:'forge.schedule-sweep/1',firedAt:null,fired:[],failed:true};
    }
    if(result.fired.length){
      try{onNotify(result);}catch{}
    }
    return result;
  };
  const timer=setInterval(sweepOnce,intervalMs);
  timer.unref?.();
  // Fire the backlog at once instead of waiting for the first tick.
  sweepOnce();
  return Object.freeze({sweepOnce,
    stop(){if(stopped)return false;stopped=true;clearInterval(timer);return true;},
    get running(){return !stopped;}});
}
