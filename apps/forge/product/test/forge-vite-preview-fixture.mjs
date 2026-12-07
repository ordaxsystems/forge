import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

export function installVitePreviewFixture(root){
  const viteRoot=path.join(root,'node_modules','vite');
  fs.mkdirSync(path.join(viteRoot,'bin'),{recursive:true});
  fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({
    name:'forge-preview-listener-fixture',
    version:'1.0.0',
    scripts:{dev:'vite --host 127.0.0.1'}
  },null,2));
  fs.writeFileSync(path.join(root,'vite.config.ts'),'export default {};');
  fs.writeFileSync(path.join(viteRoot,'package.json'),JSON.stringify({
    name:'vite',
    version:'0.0.0-test',
    type:'module',
    exports:'./index.mjs'
  },null,2));
  const viteSource=[
    "import {createServer as createHttpServer} from 'node:http';",
    'export async function loadConfigFromFile(){return {config:{plugins:[]}};}',
    'export async function createServer(options){',
    "  const httpServer=createHttpServer((req,res)=>res.end('fixture preview'));",
    '  return {httpServer,',
    '    async listen(){await new Promise((resolve,reject)=>{',
    "      httpServer.once('error',reject);",
    '      httpServer.listen(options.server.port,options.server.host,resolve);',
    '    });},',
    '    async close(){await new Promise((resolve,reject)=>httpServer.close(error=>error?reject(error):resolve()));}',
    '  };',
    '}'
  ].join('\n');
  fs.writeFileSync(path.join(viteRoot,'index.mjs'),viteSource);
  fs.writeFileSync(path.join(viteRoot,'bin','vite.js'),'// Forge preview launches the scoped runner.');
  execFileSync('git',['add','package.json','vite.config.ts','node_modules/vite'],{
    cwd:root,windowsHide:true,stdio:'ignore',timeout:10000
  });
  execFileSync('git',['commit','-qm','Vite preview fixture'],{
    cwd:root,windowsHide:true,stdio:'ignore',timeout:10000
  });
}
