import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {forgeCanvasDevPlugin} from '../src/forge-canvas-vite.mjs';
import {forgeCanvasPreviewLaunchArgv,isForgeCanvasParentOrigin} from '../src/forge-canvas-preview-launch.mjs';

const parentOrigin='http://127.0.0.1:47820';
const projectId='project_f8aabdcf-fe1c-40b6-8a67-a452ce01ff8e';

test('preview launch wraps only the authorized Vite dev script and carries exact Host scope',async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'forge-canvas-launch-'));
  try{
    await fs.writeFile(path.join(root,'package.json'),JSON.stringify({scripts:{dev:'vite --host 127.0.0.1'}}));
    const runnerPath=path.resolve('scripts/start-canvas-preview.mjs');
    const launch=forgeCanvasPreviewLaunchArgv({argv:['npm.cmd','run','dev','--','--port','5175'],
      cwd:root,projectId,previewPort:5175,parentOrigin,runnerPath});
    assert.equal(launch[0],process.execPath);
    assert.equal(launch[1],runnerPath);
    assert.deepEqual(launch.slice(2),['--root',root,'--parent-origin',parentOrigin,
      '--project-id',projectId,'--port','5175']);
    assert.throws(()=>forgeCanvasPreviewLaunchArgv({argv:['npm.cmd','run','build'],
      cwd:root,projectId,previewPort:5175,parentOrigin,runnerPath}),/vite_dev_command_required/);
    assert.throws(()=>forgeCanvasPreviewLaunchArgv({argv:['npm.cmd','run','dev'],
      cwd:root,projectId,previewPort:5175,parentOrigin:'http://localhost:47820',runnerPath}),/launch_scope_invalid/);
  }finally{await fs.rm(root,{recursive:true,force:true});}
});

test('Canvas adapter route is injected only in development and is scoped to Host and project',()=>{
  const plugin=forgeCanvasDevPlugin({parentOrigin,projectId});
  plugin.configResolved({command:'serve',mode:'development'});
  assert.deepEqual(plugin.transformIndexHtml(),[
    {tag:'script',attrs:{type:'module',src:'/__forge_canvas_dev.mjs'},injectTo:'body'}
  ]);
  let middleware=null;
  plugin.configureServer({middlewares:{use(fn){middleware=fn;}}});
  assert.equal(typeof middleware,'function');
  let status=null,headers=null,body='';
  middleware({method:'GET',url:'/__forge_canvas_dev.mjs'},{
    writeHead(code,value){status=code;headers=value;},
    end(value){body=String(value);}
  },()=>assert.fail('adapter route must be handled'));
  assert.equal(status,200);
  assert.equal(headers['Cache-Control'],'no-store');
  assert.ok(body.includes(parentOrigin));
  assert.ok(body.includes(projectId));
  middleware({method:'GET',url:'/__forge_canvas_dev.mjs?x=1'},{},()=>{});
});

test('Canvas adapter is excluded from production config',()=>{
  const plugin=forgeCanvasDevPlugin({parentOrigin,projectId});
  plugin.configResolved({command:'build',mode:'production'});
  assert.deepEqual(plugin.transformIndexHtml(),[]);
  let installed=false;
  plugin.configureServer({middlewares:{use(){installed=true;}}});
  assert.equal(installed,false);
});

test('loopback Host origin rejects external, non-loopback and malformed origins',()=>{
  assert.equal(isForgeCanvasParentOrigin(parentOrigin),true);
  for(const value of ['http://localhost:47820','https://127.0.0.1:47820',
    'http://127.0.0.1:80','http://127.0.0.1:47820/','http://127.0.0.1:47820?x=1'])
    assert.equal(isForgeCanvasParentOrigin(value),false);
});
