import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';

// F2 importer: COPIES one edition's SQLite (read-only snapshot via VACUUM INTO)
// into a destination Store. The source file is never modified. IDs are kept;
// a colliding id aborts the whole transaction. events.seq and
// checkpoints.event_seq are shifted by the destination's current max(seq).
const COPY_ORDER=[
  'tasks','lab_projects','lab_orchestrators','lab_task_bindings','lab_work_dependencies',
  'lab_work_claims','lab_command_receipts','lab_project_workspaces','lab_repository_head_evidence',
  'runs','messages','message_assets','task_conversations','conversation_completed_runs',
  'run_provisional_outputs','events','checkpoints','action_ledger','approval_ledger',
  'project_memory_items','project_memory_candidates',
  'forge_project_pages','forge_project_page_revisions','forge_project_page_task_links',
  'forge_project_presentation','forge_project_schedules','forge_schedule_notifications',
  'forge_shared_documents','forge_shared_document_events','forge_work_repository_scope'
];
// Legacy provider/autonomy tables are not used by dedicated editions and hold
// rowid references that cannot survive a copy. Their rows are only reported.
const SKIPPED_PREFIXES=['lab_autonomous_','lab_continuation_','lab_next_','lab_pilot_'];
const ORDER_BY={messages:' ORDER BY sequence,rowid',events:' ORDER BY seq'};
const IDENT=/^[a-z_][a-z0-9_]*$/;

function q(name){
  if(!IDENT.test(name))throw Error('forge_import_invalid_identifier');
  return name;
}
function tableNames(db,schema){
  return new Set(db.prepare(`SELECT name FROM ${schema}.sqlite_master WHERE type='table'`)
    .all().map(r=>r.name));
}
function columns(db,schema,table){
  return db.prepare(`PRAGMA ${schema}.table_info(${q(table)})`).all().map(c=>c.name);
}

export function importEditionDatabase({destStore,sourceFile,dryRun=false}){
  if(!destStore?.db)throw Error('forge_import_destination_required');
  if(typeof sourceFile!=='string'||!path.isAbsolute(sourceFile)||!fs.existsSync(sourceFile))
    throw Error('forge_import_source_missing');
  const snapDir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-import-'));
  const snapshot=path.join(snapDir,'source.sqlite');
  const db=destStore.db;
  try{
    const source=new DatabaseSync(sourceFile,{readOnly:true});
    try{source.exec(`VACUUM INTO '${snapshot.replaceAll("'","''")}'`);}
    finally{source.close();}
    db.exec(`ATTACH DATABASE '${snapshot.replaceAll("'","''")}' AS src`);
    try{
      const srcTables=tableNames(db,'src');
      const destTables=tableNames(db,'main');
      const sessionId=destStore.getWorkspaceSession().id;
      const offset=Number(db.prepare('SELECT COALESCE(MAX(seq),0) AS n FROM main.events').get().n);
      const report={tables:{},skipped:{},eventSeqOffset:offset,dryRun:Boolean(dryRun),projectIds:[]};
      for(const table of srcTables){
        if(SKIPPED_PREFIXES.some(p=>table.startsWith(p))){
          const n=Number(db.prepare(`SELECT COUNT(*) AS n FROM src.${q(table)}`).get().n);
          if(n>0)report.skipped[table]=n;
        }
      }
      db.exec('BEGIN IMMEDIATE');
      try{
        for(const table of COPY_ORDER){
          if(!srcTables.has(table))continue;
          const total=Number(db.prepare(`SELECT COUNT(*) AS n FROM src.${q(table)}`).get().n);
          if(total===0){report.tables[table]={source:0,copied:0};continue;}
          if(!destTables.has(table)){
            // Feature tables (pages, schedules, repository scope...) are created
            // lazily by their modules; reuse the source DDL when the destination
            // has not created them yet.
            const ddl=db.prepare("SELECT sql FROM src.sqlite_master WHERE type='table' AND name=?").get(table)?.sql;
            if(typeof ddl!=='string')throw Error('forge_import_destination_table_missing:'+table);
            db.exec(ddl);
            destTables.add(table);
          }
          const shared=columns(db,'main',table).filter(c=>columns(db,'src',table).includes(c));
          const select=shared.map(c=>{
            if(c==='workspace_session_id')return '?';
            if(table==='events'&&c==='seq')return 'seq+?';
            if(table==='checkpoints'&&c==='event_seq')return 'CASE WHEN event_seq IS NULL THEN NULL ELSE event_seq+? END';
            return q(c);
          });
          const params=shared.flatMap(c=>c==='workspace_session_id'?[sessionId]:
            (table==='events'&&c==='seq')||(table==='checkpoints'&&c==='event_seq')?[offset]:[]);
          const info=db.prepare(
            `INSERT INTO main.${q(table)}(${shared.map(q).join(',')}) `+
            `SELECT ${select.join(',')} FROM src.${q(table)}${ORDER_BY[table]??''}`).run(...params);
          report.tables[table]={source:total,copied:Number(info.changes)};
          if(Number(info.changes)!==total)throw Error('forge_import_count_mismatch:'+table);
        }
        if(srcTables.has('lab_projects'))
          report.projectIds=db.prepare('SELECT id FROM src.lab_projects ORDER BY created_at,id').all().map(r=>r.id);
        db.exec(dryRun?'ROLLBACK':'COMMIT');
      }catch(error){
        try{db.exec('ROLLBACK');}catch{/* already closed */}
        throw error;
      }
      return Object.freeze(report);
    }finally{
      db.exec('DETACH DATABASE src');
    }
  }finally{
    fs.rmSync(snapDir,{recursive:true,force:true});
  }
}
