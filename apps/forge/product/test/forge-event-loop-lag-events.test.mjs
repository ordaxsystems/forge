import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {readFileSync} from 'node:fs';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {createEventLoopLagMonitor} from '../src/forge-event-loop-monitor.mjs';

function fixture(t) {
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'forge-lag-events-'));
  const file=path.join(directory,'lag.sqlite');
  const store=new Store(file);
  const service=new OrchestratorService({store,authorize:()=>true});
  t.after(()=>{try{store.close();}catch{} fs.rmSync(directory,{recursive:true,force:true});});
  return {store,service};
}

test('F1/R2 lag overflow is persisted and exposed in hostHealth',t=>{
  const f=fixture(t);
  const monitor=createEventLoopLagMonitor({intervalMs:1000,logThresholdMs:5000,
    onLagExceeded:event=>f.store.recordEventLoopLag({...event,at:new Date().toISOString()})});
  monitor.sample(1000); // Arms the next expected tick; measures nothing.
  monitor.sample(2000); // On time.
  monitor.sample(9000); // Expected at 3000, fired at 9000: 6000 ms late.
  assert.equal(monitor.status().overThresholdCount,1);
  const rows=f.store.db.prepare(`SELECT lag_ms AS lagMs, max_lag_ms AS maxLagMs,
    over_threshold_count AS overThresholdCount, at FROM forge_event_loop_lag_events`).all();
  assert.equal(rows.length,1);
  assert.equal(rows[0].lagMs,6000);
  assert.equal(rows[0].maxLagMs,6000);
  assert.equal(rows[0].overThresholdCount,1);
  assert.equal(typeof rows[0].at,'string');
  const health=f.service.hostHealth();
  assert.equal(health.eventLoopLagEvents.length,1);
  assert.deepEqual(health.eventLoopLagEvents[0],rows[0]);
});

test('F1/R2 lag retention keeps only the last 100 overflows',t=>{
  const f=fixture(t);
  for(let i=1;i<=101;i++)
    f.store.recordEventLoopLag({lagMs:i,maxLagMs:i,overThresholdCount:1,
      at:new Date(Date.UTC(2026,11,10,0,0,i)).toISOString()});
  assert.equal(f.store.db.prepare('SELECT COUNT(*) n FROM forge_event_loop_lag_events').get().n,100);
  assert.equal(f.store.db.prepare('SELECT MIN(lag_ms) m FROM forge_event_loop_lag_events').get().m,2);
  assert.equal(f.store.db.prepare('SELECT MAX(lag_ms) m FROM forge_event_loop_lag_events').get().m,101);
  const recent=f.store.recentEventLoopLag(10);
  assert.equal(recent.length,10);
  assert.equal(recent[0].lagMs,101,'most recent first');
  assert.equal(recent[9].lagMs,92);
});

test('F1/R2 hostHealth reports an empty lag list when there is no overflow',t=>{
  const f=fixture(t);
  assert.deepEqual(f.service.hostHealth().eventLoopLagEvents,[]);
  assert.deepEqual(f.store.recentEventLoopLag(),[]);
});

test('F1/R2 lag persistence failure cannot take the Host down',t=>{
  const f=fixture(t);
  // A dead Store makes the write throw — so the sink MUST swallow it.
  f.store.close();
  assert.throws(()=>f.store.recordEventLoopLag({lagMs:6000,maxLagMs:6000,
    overThresholdCount:1,at:new Date().toISOString()}));
  // The Host sink wraps the write in try/catch (read as text: the sink is
  // not constructible in a unit fixture without the full Host composition).
  const host=readFileSync(new URL('../host/host-application.mjs',import.meta.url),'utf8');
  assert.match(host,/lagSink=\(event\)=>\{try\{store\.recordEventLoopLag\(event\);\}/);
});
