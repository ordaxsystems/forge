import fs from 'node:fs';
import path from 'node:path';

export function isForgeCanvasParentOrigin(value){
  const match=typeof value==='string'&&/^http:\/\/127\.0\.0\.1:(\d{4,5})$/.exec(value);
  if(!match)return false;
  const port=Number(match[1]);
  return Number.isSafeInteger(port)&&port>=1024&&port<=65535;
}

function isViteDevCommand(argv){
  if(!Array.isArray(argv)||argv.length<2)return false;
  const executable=path.basename(String(argv[0])).toLowerCase().replace(/\.cmd$/,'').replace(/\.exe$/,'');
  const args=argv.slice(1).map(value=>String(value).toLowerCase());
  if(['npm','pnpm','yarn','bun'].includes(executable)){
    const devRun=(args[0]==='run'&&args[1]==='dev')||args[0]==='dev';
    if(!devRun)return false;
  }else if(executable==='npx'){
    if(!args.includes('vite'))return false;
  }else if(executable==='node'){
    if(!args.some(value=>/(?:^|[\\/])vite(?:\.js)?$/i.test(value)))return false;
  }else if(executable!=='vite'&&executable!=='vite.js'){
    return false;
  }
  return true;
}

export function forgeCanvasPreviewLaunchArgv({
  argv,cwd,projectId,previewPort,parentOrigin,runnerPath
}={}){
  if(!Array.isArray(argv)||argv.length<1||typeof cwd!=='string'||!path.isAbsolute(cwd)||
     !/^project_[A-Za-z0-9-]{1,100}$/.test(projectId||'')||
     !Number.isSafeInteger(previewPort)||previewPort<1024||previewPort>65535||
     !isForgeCanvasParentOrigin(parentOrigin)||
     typeof runnerPath!=='string'||!path.isAbsolute(runnerPath))
    throw Error('forge_canvas_preview_launch_scope_invalid');
  if(!isViteDevCommand(argv))
    throw Error('forge_canvas_preview_vite_dev_command_required');
  let pkg;
  try{pkg=JSON.parse(fs.readFileSync(path.join(cwd,'package.json'),'utf8'));}catch{
    throw Error('forge_canvas_preview_package_unavailable');
  }
  if(typeof pkg?.scripts?.dev!=='string'||! /\bvite(?:\s|$)/i.test(pkg.scripts.dev))
    throw Error('forge_canvas_preview_vite_script_required');
  return [process.execPath,runnerPath,'--root',cwd,'--parent-origin',parentOrigin,
    '--project-id',projectId,'--port',String(previewPort)];
}
