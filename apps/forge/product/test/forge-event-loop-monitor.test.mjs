import test from 'node:test';
import assert from 'node:assert/strict';
import {createEventLoopLagMonitor,FORGE_EVENT_LOOP_LAG_SCHEMA,
  FORGE_EVENT_LOOP_LAG_DEFAULT_INTERVAL_MS,FORGE_EVENT_LOOP_LAG_DEFAULT_THRESHOLD_MS,
  FORGE_EVENT_LOOP_LAG_DEFAULT_LOG_COOLDOWN_MS} from '../src/forge-event-loop-monitor.mjs';

test('event-loop lag monitor measures the delay of each tick',()=>{
  const monitor=createEventLoopLagMonitor({intervalMs:1000,logThresholdMs:5000});
  monitor.sample(1000); // Arms the next expected tick; measures nothing.
  assert.equal(monitor.status().samples,0);
  monitor.sample(2000); // On time.
  assert.equal(monitor.status().samples,1);
  assert.equal(monitor.status().currentLagMs,0);
  assert.equal(monitor.status().maxLagMs,0);
  monitor.sample(9000); // Expected at 3000, fired at 9000: 6000 ms late.
  const status=monitor.status();
  assert.equal(status.samples,2);
  assert.equal(status.currentLagMs,6000);
  assert.equal(status.maxLagMs,6000);
  assert.equal(status.overThresholdCount,1);
  assert.equal(status.lastOverThresholdLagMs,6000);
  assert.equal(typeof status.maxLagAt,'string');
  assert.equal(typeof status.lastOverThresholdAt,'string');
  monitor.sample(9500); // Expected at 10000, fired early: lag is 0, never negative.
  assert.equal(monitor.status().currentLagMs,0);
  assert.equal(monitor.status().maxLagMs,6000);
  assert.equal(monitor.status().samples,3);
});

test('event-loop lag monitor reports a stall once per cooldown',()=>{
  const reported=[];
  const monitor=createEventLoopLagMonitor({intervalMs:1000,logThresholdMs:5000,
    logCooldownMs:30000,onLagExceeded:event=>reported.push(event)});
  monitor.sample(1000);
  monitor.sample(8000); // 6000 ms late: first stall, reported.
  assert.equal(reported.length,1);
  assert.equal(reported[0].lagMs,6000);
  assert.equal(reported[0].maxLagMs,6000);
  assert.equal(reported[0].overThresholdCount,1);
  monitor.sample(15000); // 6000 ms late again: counted, not reported (cooldown).
  assert.equal(monitor.status().overThresholdCount,2);
  assert.equal(reported.length,1);
  monitor.sample(46000); // 30000 ms late: counted and reported (cooldown elapsed).
  assert.equal(monitor.status().overThresholdCount,3);
  assert.equal(reported.length,2);
  assert.equal(reported[1].lagMs,30000);
  assert.equal(reported[1].maxLagMs,30000);
});

test('event-loop lag monitor starts and stops through the injected timer',()=>{
  let callback=null;
  const cleared=[];
  const timer={unrefed:false,unref(){this.unrefed=true;}};
  const monitor=createEventLoopLagMonitor({
    intervalMs:1000,
    setTimer:(fn,ms)=>{callback=fn;assert.equal(ms,1000);return timer;},
    clearTimer:value=>{cleared.push(value);}
  });
  assert.equal(monitor.isRunning(),false);
  assert.equal(monitor.start(),true);
  assert.equal(monitor.start(),false);
  assert.equal(monitor.isRunning(),true);
  assert.equal(timer.unrefed,true);
  assert.equal(typeof callback,'function');
  callback(); // First tick fires on time: lag 0, one sample.
  assert.equal(monitor.status().samples,1);
  assert.equal(monitor.status().currentLagMs,0);
  assert.equal(monitor.stop(),true);
  assert.equal(monitor.stop(),false);
  assert.deepEqual(cleared,[timer]);
  assert.equal(monitor.isRunning(),false);
});

test('event-loop lag monitor exposes its schema and defaults',()=>{
  const monitor=createEventLoopLagMonitor();
  const status=monitor.status();
  assert.equal(status.schema,FORGE_EVENT_LOOP_LAG_SCHEMA);
  assert.equal(status.schema,'forge.event-loop-lag/1');
  assert.equal(status.intervalMs,FORGE_EVENT_LOOP_LAG_DEFAULT_INTERVAL_MS);
  assert.equal(status.thresholdMs,FORGE_EVENT_LOOP_LAG_DEFAULT_THRESHOLD_MS);
  assert.equal(FORGE_EVENT_LOOP_LAG_DEFAULT_INTERVAL_MS,1000);
  assert.equal(FORGE_EVENT_LOOP_LAG_DEFAULT_THRESHOLD_MS,5000);
  assert.equal(FORGE_EVENT_LOOP_LAG_DEFAULT_LOG_COOLDOWN_MS,30000);
  assert.equal(status.running,false);
  assert.equal(status.samples,0);
  assert.equal(status.currentLagMs,0);
  assert.equal(status.maxLagMs,0);
  assert.equal(status.maxLagAt,null);
  assert.equal(status.overThresholdCount,0);
  assert.equal(status.lastOverThresholdAt,null);
  assert.equal(status.lastOverThresholdLagMs,0);
  assert.equal(Object.isFrozen(status),true);
});

test('event-loop lag monitor rejects invalid options',()=>{
  assert.throws(()=>createEventLoopLagMonitor({intervalMs:0}),
    /forge_event_loop_lag_interval_invalid/);
  assert.throws(()=>createEventLoopLagMonitor({intervalMs:10}),
    /forge_event_loop_lag_interval_invalid/);
  assert.throws(()=>createEventLoopLagMonitor({logThresholdMs:0}),
    /forge_event_loop_lag_threshold_invalid/);
  assert.throws(()=>createEventLoopLagMonitor({logCooldownMs:-1}),
    /forge_event_loop_lag_cooldown_invalid/);
  assert.throws(()=>createEventLoopLagMonitor({onLagExceeded:'yes'}),
    /forge_event_loop_lag_callback_invalid/);
  assert.throws(()=>createEventLoopLagMonitor({now:'yes'}),
    /forge_event_loop_lag_clock_invalid/);
});
