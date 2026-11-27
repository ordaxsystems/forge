import test from 'node:test';
import assert from 'node:assert/strict';
import {renderForgeMarkdown} from '../desktop/forge-markdown-view.mjs';

class FakeText{
  constructor(value){this.nodeType=3;this.textContent=String(value);}
}
class FakeElement{
  constructor(tagName){this.tagName=tagName.toLowerCase();this.children=[];this.attributes={};this.style={};}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(name,value){this.attributes[name]=String(value);}
  get textContent(){return this.children.map(child=>child.textContent).join('');}
  set textContent(value){this.children=[new FakeText(value)];}
}
function withFakeDocument(run){
  const previous=globalThis.document;
  globalThis.document={
    createElement:tag=>new FakeElement(tag),
    createTextNode:value=>new FakeText(value)
  };
  try{return run();}finally{
    if(previous===undefined)delete globalThis.document;
    else globalThis.document=previous;
  }
}
function elements(root,tag){
  return [...(root.tagName===tag?[root]:[]),...root.children.flatMap(child=>child.tagName?elements(child,tag):[])];
}

test('shared Markdown renderer presents common blocks and inline formatting',()=>withFakeDocument(()=>{
  const host=new FakeElement('main');
  renderForgeMarkdown(host,[
    '# Page title','','## Section','A **bold** and *italic* word with `code` and [docs](https://example.com/docs).',
    '','- first','- second','','1. one','2. two','','> cited text','','| Name | State |','| :--- | ---: |','| **Page** | ready |',
    '','```js','const ok = true;','```','','---'
  ].join('\n'),{omitHeading:'Page title'});
  assert.equal(elements(host,'h1').length,0);
  assert.equal(elements(host,'h3').length,1,'page heading is omitted while section headings retain hierarchy');
  assert.equal(elements(host,'strong').length,2,'bold formatting renders in prose and table cells');
  assert.equal(elements(host,'em').length,1);
  assert.equal(elements(host,'code').length,2);
  assert.equal(elements(host,'ul').length,1);
  assert.equal(elements(host,'ol').length,1);
  assert.equal(elements(host,'blockquote').length,1);
  assert.equal(elements(host,'table').length,1);
  assert.equal(elements(host,'th').length,2);
  assert.equal(elements(host,'td').length,2);
  assert.equal(elements(host,'hr').length,1);
  const link=elements(host,'a')[0];
  assert.equal(link.href,'https://example.com/docs');
  assert.equal(link.rel,'noopener noreferrer');
  assert.equal(elements(host,'pre')[0].textContent,'const ok = true;');
}));

test('unsafe HTML, links and remote images remain inert text',()=>withFakeDocument(()=>{
  const host=new FakeElement('main');
  const html='<img src=x onerror=alert(1)> [bad](javascript:alert(1)) ![remote](https://example.com/pixel.png)';
  renderForgeMarkdown(host,html);
  assert.match(host.textContent,/\<img src=x onerror=alert\(1\)>/);
  assert.match(host.textContent,/\[bad\]\(javascript:alert\(1\)\)/);
  assert.match(host.textContent,/!\[remote\]\(https:\/\/example\.com\/pixel\.png\)/);
  assert.equal(elements(host,'img').length,0);
  assert.equal(elements(host,'script').length,0);
  assert.equal(elements(host,'a').length,0);
  assert.ok(elements(host,'p')[0].children.some(child=>child.nodeType===3),
    'untrusted source is appended as text nodes');
}));

test('only HTTP and HTTPS links with no embedded credentials become anchors',()=>withFakeDocument(()=>{
  const host=new FakeElement('main');
  renderForgeMarkdown(host,'[ok](http://example.com) [secret](https://user:pass@example.com)');
  assert.equal(elements(host,'a').length,1);
  assert.equal(elements(host,'a')[0].href,'http://example.com/');
  assert.match(host.textContent,/\[secret\]\(https:\/\/user:pass@example\.com\)/);
}));
