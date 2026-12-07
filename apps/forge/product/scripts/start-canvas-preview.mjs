import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {forgeCanvasDevPlugin} from '../src/forge-canvas-vite.mjs';
import {isForgeCanvasParentOrigin} from '../src/forge-canvas-preview-launch.mjs';

function parseArgs(argv){
  const values=new Map();
  for(let i=0;i<argv.length;i++){
    const key=argv[i];
    if(!['--root','--parent-origin','--project-id','--port'].includes(key)||values.has(key)||!argv[i+1])
      throw Error('forge_canvas_preview_argument_invalid');
    values.set(key,argv[++i]);
  }
  const root=values.get('--root'),parentOrigin=values.get('--parent-origin');
  const projectId=values.get('--project-id'),port=Number(values.get('--port'));
  if(typeof root!=='string'||!path.isAbsolute(root)||
     !isForgeCanvasParentOrigin(parentOrigin)||
     !/^project_[A-Za-z0-9-]{1,100}$/.test(projectId||'')||
     !Number.isSafeInteger(port)||port<1024||port>65535)
    throw Error('forge_canvas_preview_scope_invalid');
  return {root:path.resolve(root),parentOrigin,projectId,port};
}

export async function startCanvasPreview({root,parentOrigin,projectId,port}={},onServer=()=>{}){
  const projectRoot=path.resolve(root);
  const packagePath=path.join(projectRoot,'package.json');
  const configPath=path.join(projectRoot,'vite.config.ts');
  if(!fs.statSync(projectRoot).isDirectory()||!fs.statSync(packagePath).isFile()||
     !fs.statSync(configPath).isFile())
    throw Error('forge_canvas_preview_project_files_unavailable');
  process.stdout.write('FORGE_CANVAS_PREVIEW_BOOT|resolve-vite'+String.fromCharCode(10));
  const projectRequire=createRequire(packagePath);
  const vitePath=projectRequire.resolve('vite');
  process.stdout.write('FORGE_CANVAS_PREVIEW_BOOT|import-vite'+String.fromCharCode(10));
  const vite=await import(pathToFileURL(vitePath).href);
  process.stdout.write('FORGE_CANVAS_PREVIEW_BOOT|load-config'+String.fromCharCode(10));
  const loaded=await vite.loadConfigFromFile({command:'serve',mode:'development'},configPath,projectRoot);
  if(!loaded?.config)throw Error('forge_canvas_preview_vite_config_unavailable');
  process.stdout.write('FORGE_CANVAS_PREVIEW_BOOT|create-server'+String.fromCharCode(10));
  const base=loaded.config;
  const server=await vite.createServer({
    ...base,root:projectRoot,configFile:false,mode:'development',
    server:{...(base.server||{}),host:'127.0.0.1',port,strictPort:true,preTransformRequests:false},
    plugins:[...(base.plugins||[]),forgeCanvasDevPlugin({parentOrigin,projectId})]
  });
  onServer(server);
  try{
    process.stdout.write('FORGE_CANVAS_PREVIEW_BOOT|listen'+String.fromCharCode(10));
    await server.listen();
    const address=server.httpServer?.address();
    if(!address||typeof address==='string'||address.port!==port)
      throw Error('forge_canvas_preview_listener_mismatch');
    process.stdout.write('FORGE_CANVAS_PREVIEW_READY|'+JSON.stringify({
      projectId,port,parentOrigin,configFile:path.basename(configPath)
    })+'\n');
    return server;
  }catch(error){
    await server.close().catch(()=>{});
    throw error;
  }
}

if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
  let server=null,stopping=false;
  const stop=async signal=>{
    if(stopping)return;
    stopping=true;
    const force=setTimeout(()=>process.exit(0),5000);force.unref?.();
    try{await server?.close();}catch{}
    clearTimeout(force);
    process.exit(signal?0:0);
  };
  process.once('SIGINT',()=>{void stop('SIGINT');});
  process.once('SIGTERM',()=>{void stop('SIGTERM');});
  try{
    server=await startCanvasPreview(parseArgs(process.argv.slice(2)),value=>{server=value;});
  }catch(error){
    const message=String(error?.message||'forge_canvas_preview_start_failed');
    process.stderr.write('FORGE_CANVAS_PREVIEW_FAILED='+message.replace(/[^a-z0-9_:-]/gi,'_').slice(0,180)+'\n');
    process.exitCode=1;
  }
}
