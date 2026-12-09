import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {parseWorktrees,classifyRepository,summarize} from '../scripts/forge-repo-hygiene.mjs';

const root=path.resolve('C:/repo/project');
const wt=id=>path.join(root,'.forge-worktrees',id);

test('parseWorktrees reads branch and detached entries from porcelain output',()=>{
  const out=[
    'worktree C:/repo/project','HEAD aaaaaaaa','branch refs/heads/main','',
    'worktree C:/repo/project/.forge-worktrees/t1','HEAD bbbbbbbb','branch refs/heads/forge/t1','',
    'worktree C:/elsewhere/audit','HEAD cccccccc','detached',''
  ].join('\n');
  const items=parseWorktrees(out);
  assert.equal(items.length,3);
  assert.equal(items[1].branch,'forge/t1');
  assert.equal(items[2].detached,true);
  assert.equal(items[2].branch,null);
});

test('classifyRepository links forge/<task> branches and worktrees to Tasks',()=>{
  const report=classifyRepository({root,projectId:'p1',tasks:['t1','t2'],
    worktreeRows:[{taskId:'t1',status:'active'}],
    branches:['main','forge/t1','forge/t2'],
    worktrees:[{path:root,branch:'main'},{path:wt('t1'),branch:'forge/t1'}],
    defaultBranch:'main'});
  assert.equal(report.linked,2);
  assert.deepEqual(report.orphanBranches,[]);
  assert.deepEqual(report.orphanWorktrees,[]);
  assert.deepEqual(report.staleWorktrees,[]);
  assert.equal(summarize([report]).gate,'met');
});

test('branches without a Task link and worktrees outside the Forge folder are orphans',()=>{
  const report=classifyRepository({root,projectId:'p1',tasks:['t1'],
    worktreeRows:[{taskId:'t1',status:'active'}],
    branches:['main','feat/random-work','forge/ghost'],
    worktrees:[{path:root,branch:'main'},{path:'C:/somewhere/else',branch:'feat/random-work'},
      {path:wt('ghost'),branch:'forge/ghost'}],
    defaultBranch:'main'});
  assert.deepEqual(report.orphanBranches.map(x=>[x.branch,x.reason]),
    [['feat/random-work','no_task_link'],['forge/ghost','task_missing']]);
  assert.deepEqual(report.orphanWorktrees.map(x=>x.reason),
    ['outside_forge_worktrees','task_or_record_missing']);
  const summary=summarize([report]);
  assert.equal(summary.orphans,4);
  assert.equal(summary.gate,'open');
});

test('an integrated Task whose worktree still exists is reported as stale, not orphan',()=>{
  const report=classifyRepository({root,projectId:'p1',tasks:['t1'],
    worktreeRows:[{taskId:'t1',status:'integrated'}],
    branches:['main','forge/t1'],
    worktrees:[{path:root,branch:'main'},{path:wt('t1'),branch:'forge/t1'}],
    defaultBranch:'main'});
  assert.equal(report.orphanWorktrees.length,0);
  assert.deepEqual(report.staleWorktrees.map(x=>[x.taskId,x.status]),[['t1','integrated']]);
  assert.equal(summarize([report]).gate,'met');
});
