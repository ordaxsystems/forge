#!/usr/bin/env node
// F2 importer CLI. Copies edition databases into ONE new unified database.
//   node scripts/forge-import-edition.mjs --dest <new.sqlite> \
//     --import acheguese=<file> --import forge=<file> [--default acheguese] [--dry-run]
// Sources are opened read-only (snapshot via VACUUM INTO) and never modified.
// --dry-run imports into a throw-away destination and prints the same report.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Store} from '../src/store.mjs';
import {createOrchestratorKernel} from '../src/orchestrator-kernel.mjs';
import {activateUnifiedForgeProjects} from '../src/forge-dedicated-project.mjs';
import {importEditionDatabase} from '../src/forge-import-edition.mjs';
import {resolveEdition} from '../../../../packages/edition-config/src/index.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const repoRoot=path.resolve(productRoot,'../../..');
const args=process.argv.slice(2);
const imports=[],withEditions=[];let dest=null,dryRun=false,defaultEdition=null;
for(let i=0;i<args.length;i++){
  const a=args[i];
  if(a==='--dest')dest=path.resolve(args[++i]);
  else if(a==='--import'){const [id,file]=String(args[++i]).split('=');imports.push({id,file:path.resolve(file)});}
  else if(a==='--default')defaultEdition=args[++i];
  else if(a==='--with')withEditions.push(args[++i]); // edition with no database yet: created empty
  else if(a==='--dry-run')dryRun=true;
  else{console.error('unknown argument '+a);process.exit(2);}
}
if(imports.length<1||imports.length+withEditions.length<2||(!dest&&!dryRun)){
  console.error('usage: --dest <new.sqlite> --import <edition>=<file> [--with <edition-without-db>] [--default <edition>] [--dry-run]');
  process.exit(2);
}
if(!dryRun&&fs.existsSync(dest)){console.error('forge_import_destination_exists');process.exit(3);}
const tmp=dryRun?fs.mkdtempSync(path.join(os.tmpdir(),'forge-import-dry-')):null;
const file=dryRun?path.join(tmp,'unico.sqlite'):dest;
const store=new Store(file);
let kernel;
kernel=createOrchestratorKernel({store,authorize:({context})=>context===kernel?.context});
const report={dryRun,editions:{}};
let failed=null;
try{
  const existing={};
  for(const item of imports){
    // Always imported for real into the (possibly temporary) destination so
    // that dry-run also proves the final unification succeeds.
    const r=importEditionDatabase({destStore:store,sourceFile:item.file,dryRun:false});
    existing[item.id]=r.projectIds[0];
    report.editions[item.id]={projectId:r.projectIds[0],tables:r.tables,skipped:r.skipped,
      eventSeqOffset:r.eventSeqOffset};
  }
  const editions=[...imports.map(i=>i.id),...withEditions].map(id=>resolveEdition(repoRoot,id));
  const unified=activateUnifiedForgeProjects(kernel.service,editions,
    {existingProjects:existing,defaultEditionId:defaultEdition});
  report.unifiedProjects=unified.map(p=>({editionId:p.editionId,projectId:p.projectId}));
  report.totals={
    tasks:store.db.prepare('SELECT COUNT(*) AS n FROM tasks').get().n,
    events:store.db.prepare('SELECT COUNT(*) AS n FROM events').get().n,
    messages:store.db.prepare('SELECT COUNT(*) AS n FROM messages').get().n
  };
  const expected=Object.values(report.editions).reduce((n,e)=>n+(e.tables.events?.source??0),0);
  // Every imported table is already verified copied===source by the importer.
  // Editions created empty (--with) emit their own creation events; allow only those.
  const extra=report.totals.events-expected;
  report.eventsCreatedByActivation=extra;
  report.eventsMatchSources=extra>=0&&extra<=withEditions.length*5;
  if(!report.eventsMatchSources)failed='forge_import_event_total_mismatch';
}catch(error){failed=error.message;}
finally{
  store.close();
  if(tmp)fs.rmSync(tmp,{recursive:true,force:true});
  if(failed&&!dryRun)fs.rmSync(file,{force:true});
}
console.log(JSON.stringify({ok:!failed,error:failed,...report},null,2));
process.exit(failed?1:0);
