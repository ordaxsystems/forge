#!/usr/bin/env node
// F4 gate: report local branches and worktrees that have no Forge Task.
//
//   node scripts/forge-repo-hygiene.mjs [--db <forge.sqlite>] [--json]
//
// Read-only: opens the Forge SQLite read-only and only runs read-only git
// commands (branch, worktree list). It never deletes anything; cleanup stays an
// owner-approved action. Exit code 0 = zero orphans (gate met), 1 = orphans found.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';

const TASK_BRANCH = /^forge\/([A-Za-z0-9_-]+)$/;
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

function git(root, ...args) {
  return execFileSync('git', ['-C', root, ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60_000
  }).trim();
}

export function parseWorktrees(porcelain) {
  const items = [];
  let current = null;
  for (const line of porcelain.split(/\r?\n/)) {
    if (line.startsWith('worktree ')) { current = {path: line.slice(9).trim(), branch: null, detached: false}; items.push(current); }
    else if (current && line.startsWith('branch ')) current.branch = line.slice(7).trim().replace(/^refs\/heads\//, '');
    else if (current && line === 'detached') current.detached = true;
  }
  return items;
}

export function classifyRepository({root, projectId, tasks, worktreeRows, branches, worktrees, defaultBranch}) {
  const taskIds = new Set(tasks);
  const rowByTask = new Map(worktreeRows.map(row => [row.taskId, row]));
  const orphanBranches = [], orphanWorktrees = [], staleWorktrees = [], linked = [];
  for (const branch of branches) {
    if (branch === defaultBranch) continue;
    const match = TASK_BRANCH.exec(branch);
    if (match && taskIds.has(match[1])) linked.push({branch, taskId: match[1]});
    else orphanBranches.push({branch, reason: match ? 'task_missing' : 'no_task_link'});
  }
  for (const tree of worktrees) {
    if (same(tree.path, root)) continue;
    const relative = path.relative(path.join(root, '.forge-worktrees'), tree.path);
    const taskId = relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? relative.split(path.sep)[0] : null;
    const row = taskId ? rowByTask.get(taskId) : null;
    if (!taskId || !row || !taskIds.has(taskId))
      orphanWorktrees.push({path: tree.path, branch: tree.branch, reason: taskId ? 'task_or_record_missing' : 'outside_forge_worktrees'});
    else if (row.status !== 'active')
      staleWorktrees.push({path: tree.path, branch: tree.branch, taskId, status: row.status});
  }
  return {projectId, root, defaultBranch, linked: linked.length, orphanBranches, orphanWorktrees, staleWorktrees};
}

export function auditForgeRepositories(dbFile) {
  const db = new DatabaseSync(dbFile, {readOnly: true});
  try {
    const has = name => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
    // Owner-bound checkouts live in forge_local_repository_roots; project default folders in forge_local_project_roots.
    // Both tables are created lazily, so a missing table just means nothing was bound.
    const roots = [];
    if (has('forge_local_repository_roots'))
      roots.push(...db.prepare('SELECT r.project_id AS projectId, r.canonical_root AS root, p.name FROM forge_local_repository_roots r JOIN lab_projects p ON p.id = r.project_id').all());
    if (has('forge_local_project_roots'))
      roots.push(...db.prepare('SELECT r.project_id AS projectId, r.canonical_root AS root, p.name FROM forge_local_project_roots r JOIN lab_projects p ON p.id = r.project_id').all());
    const hasWorktreeTable = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='forge_task_worktrees'").get());
    const reports = [];
    for (const {projectId, root, name} of roots) {
      if (!fs.existsSync(root)) { reports.push({projectId, name, root, error: 'root_missing'}); continue; }
      try {
        const tasks = db.prepare("SELECT b.task_id AS id FROM lab_task_bindings b WHERE b.project_id=?").all(projectId).map(row => row.id);
        const worktreeRows = hasWorktreeTable
          ? db.prepare('SELECT task_id AS taskId, status, branch_name AS branchName FROM forge_task_worktrees WHERE project_id=?').all(projectId) : [];
        const branches = git(root, 'branch', '--format=%(refname:short)').split(/\r?\n/).filter(Boolean);
        const worktrees = parseWorktrees(git(root, 'worktree', 'list', '--porcelain'));
        let defaultBranch = 'main';
        try { defaultBranch = git(root, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD').replace(/^origin\//, ''); } catch {}
        reports.push({name, ...classifyRepository({root, projectId, tasks, worktreeRows, branches, worktrees, defaultBranch})});
      } catch (error) {
        reports.push({projectId, name, root, error: String(error?.message || error).slice(0, 120)});
      }
    }
    return reports;
  } finally { db.close(); }
}

export function summarize(reports) {
  let orphans = 0;
  for (const r of reports) orphans += (r.orphanBranches?.length || 0) + (r.orphanWorktrees?.length || 0);
  return {schema: 'ordax.forge.repo-hygiene/1', repositories: reports.length, orphans, gate: reports.length === 0 ? 'unmeasured_no_bound_repositories' : orphans === 0 ? 'met' : 'open'};
}

if (process.argv[1]?.endsWith('forge-repo-hygiene.mjs')) {
  const args = process.argv.slice(2);
  const option = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : null; };
  const editionsDir = path.join(process.env.LOCALAPPDATA || os.homedir(), 'OrdaX', 'Forge', 'editions');
  const explicit = option('--db');
  const dbFiles = explicit ? [explicit]
    : (fs.existsSync(editionsDir) ? fs.readdirSync(editionsDir) : [])
      .map(edition => path.join(editionsDir, edition, 'data', edition + '.sqlite')).filter(file => fs.existsSync(file));
  const reports = dbFiles.flatMap(file => auditForgeRepositories(file));
  const summary = summarize(reports);
  if (args.includes('--json')) console.log(JSON.stringify({...summary, reports}, null, 2));
  else {
    for (const r of reports) {
      if (r.error) { console.log(`${r.name}: ERRO ${r.error}`); continue; }
      console.log(`${r.name}: ${r.linked} com Task, ${r.orphanBranches.length} branches sem Task, ${r.orphanWorktrees.length} worktrees sem Task, ${r.staleWorktrees.length} worktrees de Task encerrada`);
      for (const b of r.orphanBranches) console.log(`   branch ${b.branch} (${b.reason})`);
      for (const w of r.orphanWorktrees) console.log(`   worktree ${w.path} (${w.reason})`);
    }
    console.log(`Portao F4: ${summary.gate} (${summary.orphans} orfaos em ${summary.repositories} projetos)`);
  }
  process.exitCode = summary.orphans === 0 ? 0 : 1;
}
