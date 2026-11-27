// Shared, safe Markdown presentation for Pages and the live Workbench.
// Build DOM nodes explicitly; stored Markdown is never interpreted as HTML.
function text(host,value){host.append(document.createTextNode(String(value)));}

function safeExternalUrl(value){
  try{
    const url=new URL(value);
    return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password
      ?url.href:null;
  }catch{return null;}
}

function inline(host,value){
  const source=String(value),tokens=/(!?)\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let cursor=0,match;
  while((match=tokens.exec(source))){
    text(host,source.slice(cursor,match.index));
    const [raw,image,label,target,code,bold,italic]=match;
    if(image){
      // Keep images visible as source text so remote content never auto-loads.
      text(host,raw);
    }else if(label!==undefined){
      const href=safeExternalUrl(target);
      if(!href)text(host,raw);
      else{
        const link=document.createElement('a');
        link.href=href;link.target='_blank';link.rel='noopener noreferrer';
        inline(link,label);host.append(link);
      }
    }else if(code!==undefined){
      const node=document.createElement('code');node.textContent=code;host.append(node);
    }else if(bold!==undefined){
      const node=document.createElement('strong');inline(node,bold);host.append(node);
    }else if(italic!==undefined){
      const node=document.createElement('em');inline(node,italic);host.append(node);
    }
    cursor=tokens.lastIndex;
  }
  text(host,source.slice(cursor));
}

function listMarker(line){
  const match=/^\s*(?:(?:[-+*])\s+|(\d+)[.)]\s+)(.*)$/.exec(line);
  return match?{ordered:match[1]!==undefined,value:match[2]}:null;
}

function cells(line){
  let value=line.trim();
  if(value.startsWith('|'))value=value.slice(1);
  if(value.endsWith('|')&&!value.endsWith('\\|'))value=value.slice(0,-1);
  const result=[];let current='';
  for(let i=0;i<value.length;i++){
    const char=value[i];
    if(char==='\\'&&value[i+1]==='|'){current+='|';i++;continue;}
    if(char==='|'){result.push(current.trim());current='';continue;}
    current+=char;
  }
  result.push(current.trim());return result;
}

function isTableStart(lines,index){
  return index+1<lines.length&&lines[index].includes('|')&&
    /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[index+1]);
}

function isRule(line){return /^\s{0,3}(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(line);}
function heading(line){return /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);}
function fence(line){return /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);}
function quote(line){return /^\s{0,3}>\s?(.*)$/.exec(line);}
function startsBlock(lines,index){
  return Boolean(fence(lines[index])||heading(lines[index])||quote(lines[index])||
    listMarker(lines[index])||isRule(lines[index])||isTableStart(lines,index));
}

function table(host,lines,index){
  const header=cells(lines[index]),alignment=cells(lines[index+1]).map(cell=>
    cell.startsWith(':')&&cell.endsWith(':')?'center':cell.endsWith(':')?'right':'left');
  const wrap=document.createElement('div');wrap.className='fd-markdown-table-scroll';
  const table=document.createElement('table');table.className='fd-markdown-table';
  const thead=document.createElement('thead'),headerRow=document.createElement('tr');
  header.forEach((value,column)=>{
    const cell=document.createElement('th');cell.scope='col';
    if(alignment[column])cell.style.textAlign=alignment[column];
    inline(cell,value);headerRow.append(cell);
  });
  thead.append(headerRow);table.append(thead);
  const body=document.createElement('tbody');let next=index+2;
  while(next<lines.length&&lines[next].trim()&&lines[next].includes('|')){
    const row=document.createElement('tr');
    const values=cells(lines[next]);
    header.forEach((_,column)=>{
      const cell=document.createElement('td');
      if(alignment[column])cell.style.textAlign=alignment[column];
      inline(cell,values[column]??'');row.append(cell);
    });
    body.append(row);next++;
  }
  table.append(body);wrap.append(table);host.append(wrap);return next;
}

function codeBlock(host,lines,index,opening){
  const pre=document.createElement('pre'),code=document.createElement('code');
  const language=opening[2].trim().split(/\s+/,1)[0].toLowerCase();
  if(/^[a-z0-9_+-]{1,32}$/.test(language))code.className='language-'+language;
  const body=[];let next=index+1;
  const closing=new RegExp('^\\s{0,3}'+opening[1][0]+'{'+opening[1].length+',}\\s*$');
  while(next<lines.length&&!closing.test(lines[next]))body.push(lines[next++]);
  if(next<lines.length)next++;
  code.textContent=body.join('\n');pre.append(code);host.append(pre);return next;
}

export function renderForgeMarkdown(host,content,{omitHeading=''}={}){
  if(!host||typeof host.append!=='function')throw Error('forge_markdown_host_required');
  const lines=String(content??'').replace(/\r\n?/g,'\n').split('\n');
  let index=0,hasContent=false;
  while(index<lines.length){
    const line=lines[index];
    if(!line.trim()){index++;continue;}
    const opening=fence(line);
    if(opening){index=codeBlock(host,lines,index,opening);hasContent=true;continue;}
    const title=heading(line);
    if(title){
      index++;
      if(!hasContent&&omitHeading&&title[2].trim()===omitHeading.trim()){
        hasContent=true;continue;
      }
      const node=document.createElement('h'+Math.min(6,title[1].length+1));
      inline(node,title[2]);host.append(node);hasContent=true;continue;
    }
    if(isRule(line)){const rule=document.createElement('hr');host.append(rule);index++;hasContent=true;continue;}
    if(quote(line)){
      const quoted=[];
      while(index<lines.length){const match=quote(lines[index]);if(!match)break;quoted.push(match[1]);index++;}
      const block=document.createElement('blockquote');
      renderForgeMarkdown(block,quoted.join('\n'));host.append(block);hasContent=true;continue;
    }
    if(isTableStart(lines,index)){index=table(host,lines,index);hasContent=true;continue;}
    const marker=listMarker(line);
    if(marker){
      const list=document.createElement(marker.ordered?'ol':'ul'),ordered=marker.ordered;
      while(index<lines.length){
        const item=listMarker(lines[index]);
        if(!item||item.ordered!==ordered)break;
        const li=document.createElement('li');inline(li,item.value);list.append(li);index++;
      }
      host.append(list);hasContent=true;continue;
    }
    const paragraph=[];
    while(index<lines.length&&lines[index].trim()&&!startsBlock(lines,index))
      paragraph.push(lines[index++].trim());
    if(!paragraph.length){paragraph.push(lines[index++].trim());}
    const node=document.createElement('p');inline(node,paragraph.join(' '));
    host.append(node);hasContent=true;
  }
  return host;
}
