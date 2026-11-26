import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ForgeProjectFiles} from '../src/forge-project-files.mjs';
test('scoped removal requires exact hash and verifies absence',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'forge-remove-'));
 try {
 const b=new ForgeProjectFiles({root,workspaceLookup:()=>root,requireOwnerBinding:true});
 const id='project_test';
 const w=b.write(id,'folder/file.txt','content');
 assert.throws(()=>b.remove(id,'folder/file.txt','0'.repeat(64)),/version_conflict/);
 assert.equal(b.read(id,'folder/file.txt').sha256,w.sha256);
 assert.throws(()=>b.remove(id,'../file.txt',w.sha256),/path_invalid/);
 const r=b.remove(id,'folder/file.txt',w.sha256);
 assert.equal(r.previousSha256,w.sha256);
 assert.equal(r.absent,true);
 assert.equal(b.assertAbsent(id,'folder/file.txt'),true);
 assert.throws(()=>b.remove(id,'folder/file.txt',w.sha256),/not_found/);
 } finally {fs.rmSync(root,{recursive:true,force:true});}
});

test('scoped move verifies both endpoints and never replaces destination',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'forge-move-'));
 try {
 const b=new ForgeProjectFiles({root,workspaceLookup:()=>root,requireOwnerBinding:true});
 const id='project_test',w=b.write(id,'old.txt','content');
 b.write(id,'occupied.txt','other');
 assert.throws(()=>b.move(id,'old.txt','occupied.txt',w.sha256),/version_conflict/);
 assert.throws(()=>b.move(id,'old.txt','new.txt','0'.repeat(64)),/version_conflict/);
 assert.throws(()=>b.move(id,'old.txt','../escape.txt',w.sha256),/path_invalid/);
 const r=b.move(id,'old.txt','new.txt',w.sha256);
 assert.equal(r.absent,true);assert.equal(r.sha256,w.sha256);
 assert.equal(b.assertAbsent(id,'old.txt'),true);
 assert.equal(b.read(id,'new.txt').content,'content');
 assert.equal(b.read(id,'occupied.txt').content,'other');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
