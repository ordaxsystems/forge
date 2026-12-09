import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadEditionRegistry,parseEditionManifest,resolveEdition} from '../src/index.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const existing = loadEditionRegistry(repoRoot);

test('all editions use the same MCP implementation and isolated profiles',()=>{
  assert.deepEqual(existing.map(x=>x.id), ['acheguese','forge','ordax','tonart']);
  assert.ok(existing.every(x=>x.mcp.implementation==='forge-mcp'));
  assert.equal(new Set(existing.map(x=>x.profile.key)).size, existing.length);
  assert.equal(new Set(existing.map(x=>x.profile.databaseFile)).size, existing.length);
  assert.equal(resolveEdition(repoRoot,'acheguese').primaryRepository,'washingtonmsdj/acheguese');
  assert.equal(resolveEdition(repoRoot,'forge').primaryRepository,'ordaxsystems/forge');
  assert.equal(resolveEdition(repoRoot,'ordax').primaryRepository,'ordaxsystems/ordax-os');
  assert.equal(resolveEdition(repoRoot,'tonart').primaryRepository,'tonecosstudio/tonecosstudio');
});

test('editions declare their Core capabilities; the parser rejects anything else',()=>{
  for(const edition of existing){
    assert.deepEqual(Object.keys(edition.capabilities).sort(),
      ['appUiInspect','localUserNotes','remoteFileWrite','remoteMcp','workbench']);
    assert.ok(Object.values(edition.capabilities).every(x=>typeof x==='boolean'));
  }
  assert.deepEqual(existing.find(x=>x.id==='acheguese').capabilities,
    {workbench:true,remoteMcp:true,localUserNotes:true,remoteFileWrite:false,appUiInspect:true});
  assert.deepEqual(existing.find(x=>x.id==='ordax').capabilities,
    {workbench:true,remoteMcp:true,localUserNotes:true,remoteFileWrite:true,appUiInspect:false});
  assert.deepEqual(existing.find(x=>x.id==='forge').capabilities,
    {workbench:true,remoteMcp:true,localUserNotes:true,remoteFileWrite:false,appUiInspect:true});
  assert.deepEqual(existing.find(x=>x.id==='tonart').capabilities,
    {workbench:true,remoteMcp:true,localUserNotes:true,remoteFileWrite:false,appUiInspect:true});
  assert.throws(()=>parseEditionManifest({...existing[0],
    capabilities:{...existing[0].capabilities,workbench:'yes'}}),/invalid_capabilities$/);
  assert.throws(()=>parseEditionManifest({...existing[0],
    capabilities:{workbench:true}}),/invalid_capabilities_fields/);
  const without={...existing[0]};
  delete without.capabilities;
  assert.throws(()=>parseEditionManifest(without),/invalid_root_fields/);
});

test('does not silently default to OrdaX for unknown editions',()=>{
  assert.throws(()=>resolveEdition(repoRoot,'other'),/not_registered/);
  assert.throws(()=>resolveEdition(repoRoot,'../ordax'),/invalid_id/);
});

test('edition file cannot mint grants or declare readiness without verification',()=>{
  assert.throws(()=>parseEditionManifest({...existing[0], grants:['*']}),/invalid_root_fields/);
  assert.throws(()=>parseEditionManifest({...existing[0], mcp:{implementation:'other-mcp',mode:'shared-code-isolated-state'}}),/mcp_must_be_shared/);
  assert.throws(()=>parseEditionManifest({...existing[0], profile:{...existing[0].profile, databaseFile:'../../system.sqlite'}}),/invalid_database_file/);
  assert.throws(()=>parseEditionManifest({...existing[0], primaryRepository:'some/repo;evil'}),/invalid_repository/);
});

test('registry refuses duplicate storage authority',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'forge-editions-'));
  try {
    fs.mkdirSync(path.join(root,'editions','alpha'),{recursive:true});
    fs.mkdirSync(path.join(root,'editions','bravo'),{recursive:true});
    for(const [id,profile] of [['alpha',existing[0]],['bravo',existing[1]]]){
      const data={...profile,id,profile:{key:'same-profile',databaseFile:'same.sqlite'}};
      fs.writeFileSync(path.join(root,'editions',id,'edition.json'),JSON.stringify(data));
    }
    assert.throws(()=>loadEditionRegistry(root),/storage_collision/);
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});

test('local runtime profiles and process locks are excluded from Forge source',()=>{
  const tracked=execFileSync('git',['ls-files'],{cwd:repoRoot,encoding:'utf8',windowsHide:true})
    .split(/\r?\n/).filter(file=>file.includes('/.host-profile/')||
      /(^|\/)host-process\.lock$/.test(file));
  assert.deepEqual(tracked,[],'no profile-specific runtime process locks or stores in Git');
  const ignore=fs.readFileSync(path.join(repoRoot,'.gitignore'),'utf8');
  assert.match(ignore,/\*\*\/\.host-profile\//);
  assert.match(ignore,/\*\*\/host-process\.lock/);
});
