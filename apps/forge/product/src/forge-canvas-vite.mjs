// Explicit Vite DEV adapter. No dependency is added to the product build.
import {buildCanvasDevScript} from './forge-canvas-selection.mjs';
export function forgeCanvasDevPlugin({parentOrigin,projectId}={}){
  if(typeof parentOrigin!=='string'||!/^http:\/\/127\.0\.0\.1:[0-9]{4,5}$/.test(parentOrigin)||
     Number(new URL(parentOrigin).port)<1024||Number(new URL(parentOrigin).port)>65535||
     !/^project_[A-Za-z0-9-]{1,100}$/.test(projectId||''))throw Error('forge_canvas_dev_scope_invalid');
  const route='/__forge_canvas_dev.mjs';
  const source=buildCanvasDevScript({parentOrigin,projectId});
  let enabled=false;
  return {name:'forge-canvas-dev',apply:'serve',
    configResolved(config){enabled=config.command==='serve'&&config.mode==='development';},
    configureServer(server){
      if(!enabled)return;
      server.middlewares.use((req,res,next)=>{
        if(req.method!=='GET'||req.url!==route)return next();
        res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
        res.end(source);
      });
    },
    transformIndexHtml(){return enabled?[{tag:'script',attrs:{type:'module',src:route},injectTo:'body'}]:[];}
  };
}
