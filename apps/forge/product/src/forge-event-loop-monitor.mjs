import {performance} from 'node:perf_hooks';

// Event-loop lag monitor for the Node Host.
//
// The Host serves HTTP on the same event loop that runs the Store, the
// orchestrator and the gateway. When the machine is saturated the loop can
// stall for seconds or minutes while the process stays alive and no log
// records anything. This monitor samples the loop with one cheap interval,
// measures how late each tick fires, and (a) reports every sustained stall
// above a threshold through onLagExceeded and (b) exposes the current and
// maximum lag in the Host status, so the next stall leaves evidence instead
// of silence. It never touches SQLite and never blocks a request.
export const FORGE_EVENT_LOOP_LAG_SCHEMA='forge.event-loop-lag/1';
export const FORGE_EVENT_LOOP_LAG_DEFAULT_INTERVAL_MS=1000;
export const FORGE_EVENT_LOOP_LAG_DEFAULT_THRESHOLD_MS=5000;
export const FORGE_EVENT_LOOP_LAG_DEFAULT_LOG_COOLDOWN_MS=30000;

const isPositiveInteger=value=>Number.isSafeInteger(value)&&value>0;

export function createEventLoopLagMonitor({
  intervalMs=FORGE_EVENT_LOOP_LAG_DEFAULT_INTERVAL_MS,
  logThresholdMs=FORGE_EVENT_LOOP_LAG_DEFAULT_THRESHOLD_MS,
  logCooldownMs=FORGE_EVENT_LOOP_LAG_DEFAULT_LOG_COOLDOWN_MS,
  now=()=>performance.now(),
  wallClock=()=>Date.now(),
  setTimer=setInterval,
  clearTimer=clearInterval,
  onLagExceeded=null
}={}) {
  if(!isPositiveInteger(intervalMs)||intervalMs<50)
    throw Error('forge_event_loop_lag_interval_invalid');
  if(!isPositiveInteger(logThresholdMs))
    throw Error('forge_event_loop_lag_threshold_invalid');
  if(!Number.isSafeInteger(logCooldownMs)||logCooldownMs<0)
    throw Error('forge_event_loop_lag_cooldown_invalid');
  if(typeof now!=='function'||typeof wallClock!=='function'||
     typeof setTimer!=='function'||typeof clearTimer!=='function')
    throw Error('forge_event_loop_lag_clock_invalid');
  if(onLagExceeded!==null&&typeof onLagExceeded!=='function')
    throw Error('forge_event_loop_lag_callback_invalid');
  let timer=null;
  let expectedAt=null;
  let samples=0;
  let currentLagMs=0;
  let maxLagMs=0;
  let maxLagAt=null;
  let overThresholdCount=0;
  let lastOverThresholdAt=null;
  let lastOverThresholdLagMs=0;
  let lastLoggedAt=null;
  const tick=atMs=>{
    // The first sample only arms the next expected tick; it measures nothing.
    if(expectedAt===null){expectedAt=atMs+intervalMs;return;}
    const lagMs=Math.max(0,Math.round(atMs-expectedAt));
    expectedAt=atMs+intervalMs;
    samples+=1;
    currentLagMs=lagMs;
    if(lagMs>maxLagMs){maxLagMs=lagMs;maxLagAt=new Date(wallClock()).toISOString();}
    if(lagMs>=logThresholdMs){
      overThresholdCount+=1;
      lastOverThresholdAt=new Date(wallClock()).toISOString();
      lastOverThresholdLagMs=lagMs;
      // Log the first stall and then at most once per cooldown: a saturated
      // machine must not bury the log under one line per second.
      if(onLagExceeded!==null&&
         (lastLoggedAt===null||atMs-lastLoggedAt>=logCooldownMs)){
        lastLoggedAt=atMs;
        onLagExceeded({lagMs,maxLagMs,overThresholdCount,samples});
      }
    }
  };
  return Object.freeze({
    start(){
      if(timer!==null)return false;
      expectedAt=now()+intervalMs;
      timer=setTimer(()=>tick(now()),intervalMs);
      if(timer&&typeof timer.unref==='function')timer.unref();
      return true;
    },
    stop(){
      if(timer===null)return false;
      clearTimer(timer);
      timer=null;
      expectedAt=null;
      return true;
    },
    // Deterministic drive for tests: one tick as if the timer fired at atMs.
    sample(atMs){tick(atMs);},
    isRunning(){return timer!==null;},
    status(){
      return Object.freeze({
        schema:FORGE_EVENT_LOOP_LAG_SCHEMA,
        running:timer!==null,
        intervalMs,thresholdMs:logThresholdMs,
        samples,currentLagMs,maxLagMs,maxLagAt,
        overThresholdCount,lastOverThresholdAt,lastOverThresholdLagMs
      });
    }
  });
}
