import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {normalizeCanvasSelection,canvasSelectionHint,buildCanvasDevScript,buildCanvasParentScript,createCanvasStageLedger,normalizeCanvasInspection} from '../src/forge-canvas-selection.mjs';
import {forgeCanvasDevPlugin} from '../src/forge-canvas-vite.mjs';
const scope={parentOrigin:'http://127.0.0.1:50760',projectId:'project_canvas-fixture'};
test('Canvas emits only bounded public metadata and rejects untrusted paths',()=>{
  assert.deepEqual(normalizeCanvasSelection({path:'/ba/salvador',tag:'h1',source:'src/pages/Territory.tsx',line:12,component:'Territory',text:'private',value:'secret',cookie:'private'}),{path:'/ba/salvador',tag:'h1',source:'src/pages/Territory.tsx',line:12,component:'Territory'});
  for(const source of ['C:/Users/secret.tsx','src/../private.tsx','src/a%2Fb.tsx','https://example.test/a.tsx','src/a.tsx\n']){
    const x=normalizeCanvasSelection({path:'/',tag:'div',source,line:1});
    assert.equal(x.source,null);assert.equal(x.line,null);
  }
  assert.equal(normalizeCanvasSelection({path:'/a?token=secret',tag:'h1'}),null);
  assert.equal(normalizeCanvasSelection({path:'/',tag:'<script>'}),null);
});
test('Canvas Vite adapter is opt-in serve/development only',()=>{
  assert.throws(()=>forgeCanvasDevPlugin({...scope,parentOrigin:'https://example.test'}),/scope_invalid/);
  const plugin=forgeCanvasDevPlugin(scope);
  assert.equal(plugin.apply,'serve');
  for(const config of [{command:'build',mode:'production'},{command:'serve',mode:'production'}]){
    plugin.configResolved(config);
    assert.deepEqual(plugin.transformIndexHtml(),[]);
    plugin.configureServer({middlewares:{use(){throw Error('not allowed')}}});
  }
  plugin.configResolved({command:'serve',mode:'development'});
  assert.deepEqual(plugin.transformIndexHtml(),[{tag:'script',attrs:{type:'module',src:'/__forge_canvas_dev.mjs'},injectTo:'body'}]);
  let handler;plugin.configureServer({middlewares:{use(fn){handler=fn}}});
  let passed=0;handler({method:'POST',url:'/__forge_canvas_dev.mjs'},null,()=>passed++);
  handler({method:'GET',url:'/anything'},null,()=>passed++);
  assert.equal(passed,2);
  let body;handler({method:'GET',url:'/__forge_canvas_dev.mjs'},{writeHead(code,headers){assert.equal(code,200);assert.equal(headers['Cache-Control'],'no-store')},end(value){body=value}},()=>assert.fail('not served'));
  assert.doesNotThrow(()=>new vm.Script(body));
  assert.match(body,/event\.origin!==parentOrigin/);
  assert.match(body,/event\.source!==parent/);
  assert.match(body,/event\.isTrusted/);
  assert.doesNotMatch(body,/localStorage|document\.cookie|innerText|\.value\b/);
});
test('Canvas wrapper script validates source, origin, nonce and trusted human selection',()=>{
  const code=buildCanvasParentScript({projectId:scope.projectId,processId:'process_fixture',taskId:'task_fixture',productOrigin:'http://127.0.0.1:8099'});
  assert.doesNotThrow(()=>new vm.Script(code));
  assert.match(code,/event\.origin!==scope\.productOrigin/);
  assert.match(code,/event\.source!==frame\.contentWindow/);
  assert.match(code,/m\.requestId!==requestId/);
  assert.match(code,/event\.isTrusted/);
  assert.match(code,/forge\.canvas\.stage\/1/);
  assert.match(code,/forge\.canvas\.staged\/1/);
  assert.match(code,/m\.stageId===stageId/);
  assert.match(code,/event\.source===parent/);
  assert.doesNotMatch(code,/fetch\(|eval\(|innerHTML/);
  assert.doesNotThrow(()=>new vm.Script(buildCanvasDevScript(scope)));
});

test('Canvas accepts existing component-id, lovable id and source metadata without new tagging',()=>{
  const node=(attrs,parentElement=null,localName='div')=>({localName,parentElement,getAttribute:name=>attrs[name]??null});
  const ancestor=node({'data-component-id':'src/pages/Territory.tsx:25:8','data-lov-name':'Territory'});
  assert.deepEqual(canvasSelectionHint(node({},ancestor,'h1'),'/ba/salvador',normalizeCanvasSelection),{path:'/ba/salvador',tag:'h1',source:'src/pages/Territory.tsx',line:25,component:'Territory'});
  const lov=node({'data-lov-id':'src/components/Card.tsx:9:2','data-lov-name':'Card'});
  assert.equal(canvasSelectionHint(lov,'/',normalizeCanvasSelection).source,'src/components/Card.tsx');
  const invalid=node({'data-component-path':'C:/private.tsx','data-component-id':'src/../private.tsx:2:3'},ancestor,'h2');
  assert.equal(canvasSelectionHint(invalid,'/',normalizeCanvasSelection).source,'src/pages/Territory.tsx');
  assert.deepEqual(canvasSelectionHint(node({},null,'h1'),'/',normalizeCanvasSelection),{path:'/',tag:'h1',source:null,line:null,component:null});
  const win=node({'data-component-id':'src\\pages\\Territory.tsx:12:5'});
  assert.equal(canvasSelectionHint(win,'/',normalizeCanvasSelection).source,'src/pages/Territory.tsx');
});

test('Canvas stage receipts are idempotent and bound to the exact selection and preview',()=>{
  const admit=createCanvasStageLedger();
  const request={stageId:'12345678-1234-1234-1234-123456789abc',projectId:'project_a',
    taskId:'task_a',processId:'process_a',previewKey:'live:project_a:process_a:8099:/',
    selection:{path:'/',tag:'h1',source:'src/pages/Fixture.tsx',line:12}};
  let mutations=0;
  const apply=()=>{mutations++;return true;};
  assert.equal(admit(request,apply),true);
  assert.equal(admit({...request,selection:{...request.selection}},apply),true);
  assert.equal(admit({...request,taskId:'task_b'},apply),false);
  assert.equal(admit({...request,previewKey:request.previewKey+'other'},apply),false);
  assert.equal(admit({...request,selection:{...request.selection,line:13}},apply),false);
  assert.equal(mutations,1);
  const rejected={...request,stageId:'12345678-1234-1234-1234-123456789abd'};
  assert.equal(admit(rejected,()=>false),false);
  assert.equal(admit(rejected,apply),false);
  assert.equal(mutations,1);
  const uncertain={...request,stageId:'12345678-1234-1234-1234-123456789abe'};
  assert.equal(admit(uncertain,()=>{mutations++;throw Error('after possible effect');}),null);
  assert.equal(admit(uncertain,apply),null);
  assert.equal(mutations,2);
  assert.equal(admit({...request,stageId:'invalid'},apply),false);
  assert.equal(mutations,2);
});

test('Canvas inspection strips arbitrary metadata and rejects invalid bounds',()=>{
  const element={path:'/ba/salvador',tag:'h1',source:'src/pages/Page.tsx',line:12,component:'Page',
    rect:{x:1,y:2,width:120,height:30},value:'private',text:'private'};
  const proof={schema:'forge.canvas.inspection/2',path:element.path,viewport:{width:390,height:768},elements:[element],inputValuesIncluded:false};
  assert.deepEqual(normalizeCanvasInspection(proof),{
    schema:proof.schema,path:proof.path,viewport:proof.viewport,elements:[{path:element.path,tag:'h1',source:element.source,line:12,component:'Page',rect:element.rect}],
    inputValuesIncluded:false,truncated:false});
  assert.equal(normalizeCanvasInspection({...proof,elements:Array(81).fill(element)}),null);
  assert.equal(normalizeCanvasInspection({...proof,inputValuesIncluded:true}),null);
  assert.equal(normalizeCanvasInspection({...proof,path:'/other'}),null);
  assert.equal(normalizeCanvasInspection({...proof,viewport:{width:0,height:768}}),null);
  assert.equal(normalizeCanvasInspection({...proof,elements:[{...element,rect:{...element.rect,width:-10}}]}),null);
  assert.equal(normalizeCanvasInspection({...proof,elements:[{...element,rect:{...element.rect,x:400}}]}),null);
  assert.equal(normalizeCanvasInspection({...proof,elements:[]}).path,element.path);
  assert.deepEqual(normalizeCanvasInspection({...proof,elements:[]}).viewport,proof.viewport);
  assert.equal(normalizeCanvasInspection({...proof,elements:[{...element,rect:{...element.rect,x:NaN}}]}),null);
});
