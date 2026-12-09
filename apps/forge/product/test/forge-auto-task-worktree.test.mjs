import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {ForgeProjectDevelopment} from '../src/forge-project-development.mjs';
import {ForgeLocalWorkspaces} from '../src/forge-local-workspaces.mjs';
import {ForgeMcpOwnerTrust} from '../src/forge-mcp-owner-trust.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';

// F4: reserving a Task opens its own worktree + branch.
async function fixture(t,{autoTaskWorktree=false}={}){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-auto-wt-'));
  const folder=path.join(dir,'project');fs.mkdirSync(folder);
  const git=(...args)=>execFileSync('git',args,{cwd:folder,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
  git('init','-b','main');
  git('config','user.email','forge-test@ordax.local');
  git('config','user.name','Forge Test');
  fs.writeFileSync(path.join(folder,'README.md'),'base\n','utf8');
  git('add','README.md');git('commit','-m','base');
  const store=new Store(':memory:');
  t.after(()=>{try{store.close();}catch{}fs.rmSync(dir,{force:true,recursive:true});});
  const context={actorId:'owner',clientId:'desktop',workspaceSessionId:store.getWorkspaceSession().id};
  const workspaces=new ForgeLocalWorkspaces({store,documentsDirectory:dir});
  const trust=new ForgeMcpOwnerTrust({store,appIdentity:dir,
    scopeSignature:id=>{
      const bind=workspaces.binding(id);
      return bind?'owner-bound:'+bind.root+':'+bind.identity:'app-private:'+id;
    }});
  const development=new ForgeProjectDevelopment({store,workspaces,ownerTrust:trust});
  const svc=new OrchestratorService({store,development,autoTaskWorktree,
    authorize:({context:who})=>who===context});
  let n=0;
  const call=(operation,args={})=>svc.invoke(context,operation,{
    ...(!ORCHESTRATOR_TOOLS.find(x=>x.operation===operation).readOnly?{requestId:'auto_wt_'+(++n)}:{}),...args});
  const projectId=(await call('project_create',{name:'Auto worktree'})).result.projectId;
  workspaces.bindSelected(projectId,folder);
  trust.trustApp();trust.trust(projectId);
  development.approve(projectId,{expectedScopeHash:trust.scopeHash(projectId)});
  const orchestratorId=(await call('orchestrator_create',{projectId,name:'Coord',mission:'Coordenar'})).result.orchestratorId;
  const task=async title=>(await call('work_create',{projectId,orchestratorId,title})).result.taskId;
  return {call,projectId,task,folder,git,development,workspaces,svc,store};
}
const acquire=(f,taskId,extra={})=>f.call('work_claim',{projectId:f.projectId,taskId,action:'acquire',chatLabel:'Agente A',...extra});

test('default: a claim does not touch the filesystem unless asked',async t=>{
  const f=await fixture(t);
  const taskId=await f.task('Sem worktree');
  const claimed=await acquire(f,taskId);
  assert.equal(claimed.result.status,'acquired');
  assert.equal(claimed.result.worktree,undefined);
  assert.equal(f.workspaces.taskWorktree(f.projectId,taskId),null);
  assert.equal(fs.existsSync(path.join(f.folder,'.forge-worktrees',taskId)),false);
});

test('prepareWorktree:true on acquire opens the Task worktree and branch',async t=>{
  const f=await fixture(t);
  const taskId=await f.task('Com worktree');
  const claimed=await acquire(f,taskId,{prepareWorktree:true});
  assert.equal(claimed.result.status,'acquired');
  assert.equal(claimed.result.worktree.status,'active');
  assert.equal(claimed.result.worktree.branchName,'forge/'+taskId);
  assert.equal(claimed.result.worktree.alreadyPrepared,false);
  assert.equal(fs.existsSync(path.join(f.folder,'.forge-worktrees',taskId)),true);
  assert.equal(f.git('branch','--list','forge/'+taskId).includes('forge/'+taskId),true);
  assert.equal(f.workspaces.taskWorktree(f.projectId,taskId).status,'active');
  assert.equal(f.store.db.prepare('PRAGMA quick_check').get().quick_check,'ok');
});

test('Host default autoTaskWorktree opens it for every claim; per-call false opts out',async t=>{
  const f=await fixture(t,{autoTaskWorktree:true});
  const a=await f.task('Auto A'),b=await f.task('Auto B');
  const claimedA=await acquire(f,a);
  assert.equal(claimedA.result.worktree.status,'active');
  assert.equal(claimedA.result.worktree.branchName,'forge/'+a);
  const claimedB=await acquire(f,b,{prepareWorktree:false});
  assert.equal(claimedB.result.status,'acquired');
  assert.equal(claimedB.result.worktree,undefined);
  assert.equal(f.workspaces.taskWorktree(f.projectId,b),null);
});

test('a worktree problem never undoes the claim and is reported on the result',async t=>{
  const f=await fixture(t);
  const taskId=await f.task('Main suja');
  fs.writeFileSync(path.join(f.folder,'stray.txt'),'not committed\n','utf8');
  const claimed=await acquire(f,taskId,{prepareWorktree:true});
  assert.equal(claimed.status,'succeeded');
  assert.equal(claimed.result.status,'acquired');
  assert.equal(typeof claimed.result.claimToken,'string');
  assert.equal(claimed.result.worktree.status,'unavailable');
  assert.equal(claimed.result.worktree.reason,'forge_worktree_main_dirty');
  assert.equal(f.workspaces.taskWorktree(f.projectId,taskId),null);
  const row=f.store.db.prepare('SELECT status FROM lab_work_claims WHERE task_id=?').get(taskId);
  assert.equal(row.status,'active');
});

test('re-acquiring after release reuses the same worktree',async t=>{
  const f=await fixture(t);
  const taskId=await f.task('Reservar de novo');
  const first=await acquire(f,taskId,{prepareWorktree:true});
  assert.equal(first.result.worktree.alreadyPrepared,false);
  const release=await f.call('work_claim',{projectId:f.projectId,taskId,action:'release',
    claimToken:first.result.claimToken,generation:first.result.claim.generation});
  assert.equal(release.result.status,'released');
  const second=await acquire(f,taskId,{prepareWorktree:true});
  assert.equal(second.result.status,'acquired');
  assert.equal(second.result.worktree.status,'active');
  assert.equal(second.result.worktree.alreadyPrepared,true);
  assert.equal(second.result.worktree.branchName,'forge/'+taskId);
});

test('without the native development service the claim still succeeds',async t=>{
  const store=new Store(':memory:');
  t.after(()=>{try{store.close();}catch{}});
  const context={actorId:'owner',clientId:'desktop',workspaceSessionId:store.getWorkspaceSession().id};
  const svc=new OrchestratorService({store,authorize:()=>true});
  let n=0;
  const call=(operation,args)=>svc.invoke(context,operation,{requestId:'no_dev_'+(++n),...args});
  const projectId=(await call('project_create',{name:'Sem dev'})).result.projectId;
  const orchestratorId=(await call('orchestrator_create',{projectId,name:'C',mission:'M'})).result.orchestratorId;
  const taskId=(await call('work_create',{projectId,orchestratorId,title:'T'})).result.taskId;
  const claimed=await call('work_claim',{projectId,taskId,action:'acquire',chatLabel:'X',prepareWorktree:true});
  assert.equal(claimed.result.status,'acquired');
  assert.equal(claimed.result.worktree.status,'unavailable');
  assert.equal(claimed.result.worktree.reason,'forge_development_unavailable');
});
