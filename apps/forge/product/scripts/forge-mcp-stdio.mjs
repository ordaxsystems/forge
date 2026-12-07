#!/usr/bin/env node
// Standard MCP (stdio) bridge to the running Forge Host's Owner-local MCP, so
// ANY MCP client (Claude Desktop/Code, Codex, Cursor, VS Code...) works through
// the Forge with the same tools, claims and receipts, and every call is shown
// live in the App. No tool logic here: JSON-RPC lines are relayed verbatim.
//
// Client config:  {"command":"node","args":["<forge>/apps/forge/product/scripts/forge-mcp-stdio.mjs","--edition","<edition-id>"]}
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';

const argv=process.argv.slice(2);
const edition=argv[0]==='--edition'&&argv[1]?argv[1]:process.env.FORGE_EDITION??null;
if(!edition||!/^[a-z][a-z0-9-]{1,39}$/.test(edition)){
  process.stderr.write('[forge-mcp-stdio] forge_mcp_edition_required: pass --edition <edition-id> or set FORGE_EDITION\n');
  process.exit(2);
}
const here=path.dirname(fileURLToPath(import.meta.url));
const manifest=JSON.parse(fs.readFileSync(path.resolve(here,'../../../../editions',edition,'edition.json'),'utf8'));
const connectionFile=path.join(process.env.LOCALAPPDATA??'','OrdaX','Forge','editions',
  manifest.profile.key,'owner-local-mcp.json');
const log=message=>process.stderr.write('[forge-mcp-stdio] '+message+'\n');

let session=null,initializeParams=null;
function connection(){
  const value=JSON.parse(fs.readFileSync(connectionFile,'utf8'));
  process.kill(value.pid,0);
  return value;
}
async function post(message,{retry=true}={}){
  let conn;
  try{conn=connection();}
  catch{throw Error('Forge não está aberto: abra o Forge '+manifest.label+' (launcher do Owner) e tente de novo.');}
  const headers={'Content-Type':'application/json','Authorization':'Bearer '+conn.token};
  if(session&&message.method!=='initialize')headers['Mcp-Session-Id']=session;
  const res=await fetch(conn.endpoint,{method:'POST',headers,body:JSON.stringify(message)});
  const sid=res.headers.get('mcp-session-id');
  if(sid)session=sid;
  if(res.status===202)return null;
  const body=await res.json().catch(()=>null);
  // The Host restarted (new bearer/session): re-handshake once, transparently.
  if(retry&&(res.status===401||res.status===404)&&initializeParams&&message.method!=='initialize'){
    session=null;
    await post({jsonrpc:'2.0',id:'forge-stdio-reinit',method:'initialize',params:initializeParams},{retry:false});
    await post({jsonrpc:'2.0',method:'notifications/initialized'},{retry:false});
    return post(message,{retry:false});
  }
  if(!res.ok)throw Error(body?.error??('http_'+res.status));
  return body;
}
const write=value=>process.stdout.write(JSON.stringify(value)+'\n');
const rl=readline.createInterface({input:process.stdin});
let queue=Promise.resolve();
rl.on('line',line=>{
  if(!line.trim())return;
  let message;
  try{message=JSON.parse(line);}catch{return write({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});}
  queue=queue.then(async()=>{
    if(message.method==='initialize'){initializeParams=message.params;session=null;}
    try{
      const reply=await post(message);
      if(reply&&Object.hasOwn(message,'id'))write(reply);
    }catch(error){
      if(Object.hasOwn(message,'id'))
        write({jsonrpc:'2.0',id:message.id,error:{code:-32001,message:String(error?.message??error)}});
      else log(String(error?.message??error));
    }
  });
});
rl.on('close',()=>{void queue.finally(()=>process.exit(0));});
