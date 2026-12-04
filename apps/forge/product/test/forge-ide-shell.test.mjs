import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHostBrowserServer} from '../host/host-browser-server.mjs';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const shellPath=path.join(productRoot,'desktop','forge-ide-shell.js');
const shellSource=readFileSync(shellPath,'utf8');

class FakeElement {
  constructor(tag='div') {
    this.tagName=tag;
    this.attributes=new Map();
    this.children=[];
    this.dataset={};
    this.listeners=new Map();
    this.classes=new Set();
    this.classList={
      add:(...names)=>names.forEach(name=>this.classes.add(name)),
      contains:name=>this.classes.has(name),
      toggle:(name,force)=>{const next=force??!this.classes.has(name);if(next)this.classes.add(name);else this.classes.delete(name);return next;}
    };
    this.style={properties:{},setProperty:(name,value)=>{this.style.properties[name]=String(value);}};
    this.options=[];
    this.value='';
    this.hidden=false;
    this._textContent='';
  }
  setAttribute(name,value) {
    this.attributes.set(name,String(value));
    if(name==='class')for(const token of String(value).split(' ').filter(Boolean))this.classes.add(token);
  }
  getAttribute(name) { return this.attributes.has(name)?this.attributes.get(name):null; }
  append(...nodes) { for(const node of nodes){this.children.push(node);node.parentElement=this;} }
  prepend(...nodes) { for(const node of nodes){this.children.unshift(node);node.parentElement=this;} }
  addEventListener(type,handler) {
    const listeners=this.listeners.get(type)||[];
    listeners.push(handler);this.listeners.set(type,listeners);
  }
  click() { for(const handler of this.listeners.get('click')||[])handler({stopPropagation(){}}); }
  dispatchEvent(event) {
    for(const handler of this.listeners.get(event.type)||[])handler(event);
    return true;
  }
  querySelector(selector) { return this.queryMap?.get(selector)||null; }
  focus() { this.focused=true; }
  set textContent(value) { this._textContent=String(value);this.children=[]; }
  get textContent() { return this._textContent; }
}

function createFixture(storage=new Map()) {
  const ids=[
    '#forgeLiveDocumentSelect','#forgeLiveEditorPane','#forgeLivePreviewPane',
    '#forgeLiveEvidencePane','#fdInspectorPreviewTab','#workSurfaceFrame',
    '#workSurfaceRefresh','#forgeLiveDocumentStatus','#previewRuntimeState',
    '#workSurfaceProof','#workSurfaceFilename','#workSurfacePreview',
    '#forgeLiveTaskContext','#forgeLiveNarrationStatus','#forgeLiveWorkbench','.left-rail'
  ];
  const elements=new Map(ids.map(selector=>[selector,new FakeElement()]));
  const document={
    body:new FakeElement('body'),
    documentElement:new FakeElement('html'),
    createElement:tag=>new FakeElement(tag),
    querySelector:selector=>elements.get(selector)||null,
    addEventListener(){},
  };
  const workbench=elements.get('#forgeLiveWorkbench');
  workbench.queryMap=new Map([
    ['.fd-workbench-columns',new FakeElement()],
    ['.fd-workbench-inspector',new FakeElement()],
    ['.fd-workbench-conversation',new FakeElement()]
  ]);
  const select=elements.get('#forgeLiveDocumentSelect');
  select.options=[{value:'src/App.tsx',textContent:'src/App.tsx',selected:true}];
  const tab=elements.get('#fdInspectorPreviewTab');
  tab.setAttribute('aria-selected','true');
  const frame=elements.get('#workSurfaceFrame');
  frame.setAttribute('src','about:blank');
  elements.get('#workSurfacePreview').hidden=false;
  const localStorage={
    getItem:key=>storage.has(key)?storage.get(key):null,
    setItem:(key,value)=>storage.set(key,String(value))
  };
  const sandbox={
    document,localStorage,
    window:{crypto:{randomUUID:()=> 'fixture-uuid'}},
    MutationObserver:class { observe(){} disconnect(){} },
    setInterval(){return 1;},
    requestAnimationFrame(callback){callback();},
    Event:class {constructor(type){this.type=type;}},
    console
  };
  vm.runInNewContext(shellSource,sandbox,{filename:shellPath});
  return {api:sandbox.window.fdIde,elements,storage,workbench};
}

test('responsive preview API applies exact dimensions and exposes the forge.ide.state/2 snapshot',()=>{
  const {api,elements}=createFixture();
  assert.ok(api,'the IDE control surface is mounted');
  assert.equal(api.getState().schema,'forge.ide.state/2');
  assert.deepEqual(JSON.parse(JSON.stringify(api.listDevices().map(item=>item.id))),['fluid','tablet','mobile']);
  assert.equal(api.setCustomSize(834,1194),true);
  assert.equal(elements.get('#forgeLivePreviewPane').style.properties['--fd-ide-device-width'],'834px');
  assert.equal(elements.get('#forgeLivePreviewPane').style.properties['--fd-ide-device-height'],'1194px');
  const presets=JSON.parse(JSON.stringify(api.listDevices().map(item=>({
    id:item.id,label:item.label,width:item.width,height:item.height,builtin:!!item.builtin
  }))));
  assert.deepEqual(
    JSON.parse(JSON.stringify(api.getState().responsive)),
    {device:'custom',width:834,height:1194,presets}
  );
  assert.equal(api.setCustomSize(199,1194),false,'out-of-range values do not alter the preview');
  assert.equal(api.getState().responsive.width,834);
  api.setDevice('tablet');
  assert.equal(elements.get('#forgeLivePreviewPane').style.properties['--fd-ide-device-width'],'768px');
  assert.equal(api.getState().responsive.device,'tablet');
});

test('visible responsive controls apply and save a user-named area',()=>{
  const {api,elements,workbench,storage}=createFixture();
  const columns=workbench.queryMap.get('.fd-workbench-columns');
  const previewColumn=columns.children[1];
  const toolbar=previewColumn.children[0];
  const sizeRow=toolbar.children[3];
  const [width,height,apply,name,save]=sizeRow.children;
  width.value='834';
  height.value='1194';
  apply.click();
  assert.equal(api.getState().responsive.width,834);
  assert.equal(api.getState().responsive.height,1194);
  name.value='iPad Retrato';
  save.click();
  assert.ok(api.listDevices().some(item=>item.label==='iPad Retrato'));
  assert.equal(JSON.parse(storage.get('fdIdeCustomDevicePresets'))[0].label,'iPad Retrato');
});

test('named responsive areas persist across reloads and can be removed',()=>{
  const storage=new Map();
  const first=createFixture(storage);
  const id=first.api.addPreset('iPad Retrato',834,1194);
  assert.ok(id);
  assert.equal(first.api.getState().responsive.device,id);
  assert.ok(first.api.listDevices().some(item=>item.id===id&&item.label==='iPad Retrato'));
  const saved=JSON.parse(storage.get('fdIdeCustomDevicePresets'));
  assert.equal(saved.length,1);
  assert.equal(saved[0].width,834);
  assert.equal(saved[0].height,1194);

  const reloaded=createFixture(storage);
  assert.ok(reloaded.api.listDevices().some(item=>item.id===id&&item.label==='iPad Retrato'),
    'custom area survives a new UI instance');
  reloaded.api.setDevice(id);
  reloaded.api.removePreset(id);
  assert.ok(!reloaded.api.listDevices().some(item=>item.id===id));
  assert.deepEqual(JSON.parse(storage.get('fdIdeCustomDevicePresets')),[]);
  assert.equal(reloaded.api.getState().responsive.device,'fluid');
});

test('invalid persisted presets are ignored and custom dimensions cannot bypass UI bounds',()=>{
  const storage=new Map([['fdIdeCustomDevicePresets',JSON.stringify([
    {id:'custom_good',label:'Tablet Wide',width:1024,height:768},
    {id:'custom_bad',label:'Bad width',width:9000,height:768},
    {id:'fluid',label:'Overrides built-in',width:800,height:600},
    null
  ])]]);
  const {api}=createFixture(storage);
  assert.deepEqual(JSON.parse(JSON.stringify(api.listDevices().map(item=>item.id))),['fluid','tablet','mobile','custom_good']);
  assert.equal(api.setCustomSize(Number.NaN,768),false);
  assert.equal(api.addPreset('Bad',9000,768),null);
});

test('Host serves the IDE stylesheet and script through its explicit static allowlist',async()=>{
  const server=createHostBrowserServer({
    productRoot,assetsRoot:path.join(productRoot,'data','assets'),invoke:async()=>null
  });
  const {origin}=await server.listen();
  try {
    const page=await fetch(origin+'/');
    assert.equal(page.status,200);
    const html=await page.text();
    assert.match(html,/forge-ide\.css\?v=11/);
    assert.match(html,/forge-ide-shell\.js\?v=7/);
    const [cssResponse,scriptResponse]=await Promise.all([
      fetch(origin+'/forge-ide.css'),
      fetch(origin+'/forge-ide-shell.js')
    ]);
    assert.equal(cssResponse.status,200);
    assert.match(cssResponse.headers.get('content-type'),/text\/css/);
    assert.equal(scriptResponse.status,200);
    assert.match(scriptResponse.headers.get('content-type'),/javascript/);
    const css=await cssResponse.text();
    const script=await scriptResponse.text();
    assert.match(css,/--fd-ide-device-width/);
    assert.match(css,/overflow: auto/);
    assert.doesNotMatch(css,/max-width: 100%/,'device emulation must not clamp requested widths');
    assert.match(script,/setCustomSize/);
    assert.match(script,/addPreset/);
    assert.match(script,/fdIdeCustomDevicePresets/);
  } finally {
    await server.close();
  }
});
