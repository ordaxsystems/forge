import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';

const productRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const bridgePath=path.join(productRoot,'desktop','host-browser-bridge.js');

function element(id) {
  return {id,hidden:true,textContent:'',disabled:false,dataset:{},listeners:new Map(),
    addEventListener(name,callback){this.listeners.set(name,callback);},
    close(){this.open=false;},showModal(){this.open=true;}};
}

async function createHostBridgeHarness(fetchImpl) {
  const source=await fs.readFile(bridgePath,'utf8');
  const ids=['hostBrowserSessionNotice','hostBrowserSessionTitle','hostBrowserSessionMessage',
    'hostBrowserOfflineNotice','hostBrowserOfflineTitle','hostBrowserOfflineMessage',
    'hostBrowserControls','hostBrowserStatusSummary','hostBrowserShutdown','hostBrowserShutdownStatus',
    'hostBrowserConfirmation','hostBrowserConfirmationTitle','hostBrowserConfirmationMessage',
    'hostBrowserConfirmationDetail','hostBrowserConfirmationStatus','hostBrowserConfirmationApprove','hostBrowserConfirmationCancel',
    'hostBrowserReconnectNow'];
  const elements=new Map(ids.map(id=>[id,element(id)]));
  const document={documentElement:{dataset:{}},getElementById:id=>elements.get(id)||null};
  const fetchCalls=[];
  class EventSourceFixture {
    static instances=[];
    constructor(url){this.url=url;this.listeners=new Map();EventSourceFixture.instances.push(this);}
    addEventListener(name,callback){this.listeners.set(name,callback);}
    close(){this.closed=true;}
    emit(name,event={data:'{}'}){this.listeners.get(name)?.(event);}
  }
  const timers=new Set();
  const windowListeners=new Map();
  const documentListeners=new Map();
  const windowObj={addEventListener(name,callback){
    let set=windowListeners.get(name);if(!set)windowListeners.set(name,set=new Set());set.add(callback);},
    removeEventListener(name,callback){windowListeners.get(name)?.delete(callback);},
    emit(name,...args){for(const callback of windowListeners.get(name)||[])callback(...args);}};
  const documentWithEvents={...document,visibilityState:'visible',
    addEventListener(name,callback){
      let set=documentListeners.get(name);if(!set)documentListeners.set(name,set=new Set());set.add(callback);},
    removeEventListener(name,callback){documentListeners.get(name)?.delete(callback);},
    emit(name,...args){for(const callback of documentListeners.get(name)||[])callback(...args);}};
  const context={window:windowObj,location:{protocol:'http:',hostname:'127.0.0.1'},document:documentWithEvents,
    setTimeout:(callback,delay,...args)=>{const id=setTimeout(()=>{timers.delete(id);callback(...args);},delay);timers.add(id);return id;},
    clearTimeout:id=>{timers.delete(id);clearTimeout(id);},
    EventSource:EventSourceFixture,fetch:async(url,options)=>{fetchCalls.push({url,options});return fetchImpl(url,options);}};
  vm.runInNewContext(source,context,{filename:bridgePath});
  await context.window.ordaxHost.ready;
  return {window:context.window,document:documentWithEvents,elements,fetchCalls,EventSource:EventSourceFixture,
    clearTimers(){for(const id of timers)clearTimeout(id);timers.clear();}};
}

test('Host bridge reports a dead transport and never retries an uncertain POST',async()=>{
  let invokeCount=0;
  const harness=await createHostBridgeHarness(async url=>{
    if(url==='/api/session')return {ok:true,status:200,json:async()=>({ok:true})};
    if(url==='/api/invoke'){invokeCount++;throw new TypeError('connection refused');}
    throw new Error('unexpected_route');
  });

  await assert.rejects(harness.window.ordax.orchestratorInvoke('project_create',{}),error=>{
    assert.equal(error.code,'host_request_outcome_unknown');
    assert.equal(error.transportOutcome,'unknown');
    return true;
  });
  assert.equal(invokeCount,1);
  assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'offline');
  assert.equal(harness.elements.get('hostBrowserOfflineNotice').hidden,false);
  assert.equal(harness.elements.get('hostBrowserOfflineTitle').textContent,'Resultado da solicitação incerto');
  assert.equal(harness.elements.get('hostBrowserSessionNotice').hidden,true);
  assert.equal(harness.elements.get('hostBrowserControls').hidden,true);

  await assert.rejects(harness.window.ordax.orchestratorInvoke('project_create',{}),error=>{
    assert.equal(error.code,'host_transport_offline');
    assert.equal(error.transportOutcome,'not_submitted');
    return true;
  });
  assert.equal(invokeCount,1,'a failed action must not be replayed after reconnect is required');
});

test('Host event stream marks offline and restores controls only after a real reconnect',async()=>{
  const harness=await createHostBridgeHarness(async url=>{
    if(url==='/api/session')return {ok:true,status:200,json:async()=>({ok:true})};
    if(url==='/api/invoke')return {ok:true,status:200,json:async()=>({state:'active'})};
    throw new Error('unexpected_route');
  });
  harness.window.ordax.onOrchestratorChanged(()=>{});
  await new Promise(resolve=>setImmediate(resolve));
  const stream=harness.EventSource.instances[0];
  assert.ok(stream);

  stream.emit('error');
  assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'offline');
  assert.equal(harness.elements.get('hostBrowserOfflineNotice').hidden,false);
  await assert.rejects(harness.window.ordax.orchestratorInvoke('status',{}),error=>error.code==='host_transport_offline');
  assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/invoke').length,0);

  stream.emit('open');
  assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'ready');
  assert.equal(harness.elements.get('hostBrowserOfflineNotice').hidden,true);
  assert.equal(harness.elements.get('hostBrowserControls').hidden,false);
  assert.deepEqual(await harness.window.ordax.orchestratorInvoke('status',{}),{state:'active'});
  assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/invoke').length,1);
});

test('Host keeps authorization pending while offline and submits a decision only after reconnect',async()=>{
  const harness=await createHostBridgeHarness(async(url)=>{
    if(url==='/api/session')return {ok:true,status:200,json:async()=>({ok:true})};
    if(url==='/api/confirmation')return {ok:true,status:200,json:async()=>({resolved:true})};
    throw new Error('unexpected_route');
  });
  harness.window.ordax.onOrchestratorChanged(()=>{});
  await new Promise(resolve=>setImmediate(resolve));
  const stream=harness.EventSource.instances[0];
  const dialog=harness.elements.get('hostBrowserConfirmation');
  const approve=harness.elements.get('hostBrowserConfirmationApprove');
  const cancel=harness.elements.get('hostBrowserConfirmationCancel');
  stream.emit('confirm',{data:JSON.stringify({id:'approval-1',title:'Confirmar',message:'Enviar ação'})});
  assert.equal(dialog.open,true);
  assert.equal(approve.disabled,false);

  stream.emit('error');
  assert.equal(approve.disabled,true);
  assert.equal(cancel.disabled,true);
  assert.match(harness.elements.get('hostBrowserConfirmationStatus').textContent,/continua pendente/);
  await approve.listeners.get('click')({preventDefault(){}});
  assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/confirmation').length,0);
  assert.equal(dialog.open,true);

  stream.emit('open');
  assert.equal(approve.disabled,false);
  await cancel.listeners.get('click')({preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/confirmation').length,1);
  assert.equal(JSON.parse(harness.fetchCalls.find(call=>call.url==='/api/confirmation').options.body).approved,false);
  assert.equal(dialog.open,false);
});

test('Host freezes an authorization when the decision response is uncertain',async()=>{
  const harness=await createHostBridgeHarness(async(url)=>{
    if(url==='/api/session')return {ok:true,status:200,json:async()=>({ok:true})};
    if(url==='/api/confirmation')throw new TypeError('connection reset');
    throw new Error('unexpected_route');
  });
  harness.window.ordax.onOrchestratorChanged(()=>{});
  await new Promise(resolve=>setImmediate(resolve));
  const stream=harness.EventSource.instances[0];
  const dialog=harness.elements.get('hostBrowserConfirmation');
  const approve=harness.elements.get('hostBrowserConfirmationApprove');
  stream.emit('confirm',{data:JSON.stringify({id:'approval-uncertain',title:'Confirmar',message:'Enviar ação'})});
  approve.listeners.get('click')({preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(dialog.open,true);
  assert.equal(approve.disabled,true);
  assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'offline');
  assert.equal(harness.elements.get('hostBrowserOfflineNotice').hidden,false);
  assert.match(harness.elements.get('hostBrowserConfirmationStatus').textContent,/decisão chegou ao Host/);

  stream.emit('open');
  assert.equal(approve.disabled,true,'reconnect must not automatically replay an uncertain authorization');
  approve.listeners.get('click')({preventDefault(){}});
  assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/confirmation').length,1);
});

test('Host reconnects by itself after the event stream dies',async()=>{
  const harness=await createHostBridgeHarness(async url=>{
    if(url==='/api/session')return {ok:true,status:200,json:async()=>({ok:true})};
    if(url==='/api/invoke')return {ok:true,status:200,json:async()=>({state:'active'})};
    throw new Error('unexpected_route');
  });
  try {
    harness.window.ordax.onOrchestratorChanged(()=>{});
    await new Promise(resolve=>setImmediate(resolve));
    const firstStream=harness.EventSource.instances[0];
    assert.ok(firstStream);
    firstStream.emit('error');
    assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'offline');
    assert.equal(harness.elements.get('hostBrowserOfflineTitle').textContent,'Host reiniciado — reconectando…');
    await assert.rejects(harness.window.ordax.orchestratorInvoke('status',{}),error=>error.code==='host_transport_offline');
    const deadline=Date.now()+5000;
    while(harness.fetchCalls.filter(call=>call.url==='/api/session').length<2&&Date.now()<deadline)
      await new Promise(resolve=>setTimeout(resolve,50));
    assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/session').length,2);
    assert.equal(harness.EventSource.instances.length,2,'a dead stream must be replaced, not reused');
    assert.equal(firstStream.closed,true);
    const secondStream=harness.EventSource.instances[1];
    secondStream.emit('open');
    assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'ready');
    assert.equal(harness.elements.get('hostBrowserOfflineNotice').hidden,true);
    assert.deepEqual(await harness.window.ordax.orchestratorInvoke('status',{}),{state:'active'});
    assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/invoke').length,1);
  } finally {
    harness.clearTimers();
  }
});

test('Host keeps probing with backoff but creates no stream while the host is down',async()=>{
  let sessionUp=true;
  const harness=await createHostBridgeHarness(async url=>{
    if(url==='/api/session'){
      if(!sessionUp)throw new TypeError('connection refused');
      return {ok:true,status:200,json:async()=>({ok:true})};
    }
    throw new Error('unexpected_route');
  });
  try {
    harness.window.ordax.onOrchestratorChanged(()=>{});
    await new Promise(resolve=>setImmediate(resolve));
    sessionUp=false;
    harness.EventSource.instances[0].emit('error');
    assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'offline');
    const deadline=Date.now()+5000;
    while(harness.fetchCalls.filter(call=>call.url==='/api/session').length<3&&Date.now()<deadline)
      await new Promise(resolve=>setTimeout(resolve,50));
    assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/session').length,3);
    assert.equal(harness.EventSource.instances.length,1,'no stream may be created while the host is down');
    assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'offline');
    sessionUp=true;
    const reconnectDeadline=Date.now()+8000;
    while(harness.EventSource.instances.length<2&&Date.now()<reconnectDeadline)
      await new Promise(resolve=>setTimeout(resolve,50));
    assert.equal(harness.EventSource.instances.length,2);
    harness.EventSource.instances[1].emit('open');
    assert.equal(harness.document.documentElement.dataset.ordaxHostSession,'ready');
  } finally {
    harness.clearTimers();
  }
});

test('Reconnect now button probes the host immediately',async()=>{
  const harness=await createHostBridgeHarness(async url=>{
    if(url==='/api/session')return {ok:true,status:200,json:async()=>({ok:true})};
    throw new Error('unexpected_route');
  });
  try {
    harness.window.ordax.onOrchestratorChanged(()=>{});
    await new Promise(resolve=>setImmediate(resolve));
    harness.EventSource.instances[0].emit('error');
    assert.equal(harness.elements.get('hostBrowserOfflineNotice').hidden,false);
    const reconnectButton=harness.elements.get('hostBrowserReconnectNow');
    assert.ok(reconnectButton);
    reconnectButton.listeners.get('click')();
    const deadline=Date.now()+2000;
    while(harness.fetchCalls.filter(call=>call.url==='/api/session').length<2&&Date.now()<deadline)
      await new Promise(resolve=>setTimeout(resolve,50));
    assert.equal(harness.fetchCalls.filter(call=>call.url==='/api/session').length,2,'the button must probe without waiting for the backoff');
    assert.equal(harness.EventSource.instances.length,2);
  } finally {
    harness.clearTimers();
  }
});
