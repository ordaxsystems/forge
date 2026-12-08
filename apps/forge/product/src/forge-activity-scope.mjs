// Which "paper" an action belongs to. The Forge (the pen) keeps one activity
// per project; operations on the Forge itself and its automatic maintenance
// are the Forge's own work and never belong to a project's timeline.
//
// The rule is structural, so it holds for every project that enters the
// Forge: a catalog operation whose input carries a projectId is project work;
// one without projectId (status, health, projects list, inspecting the Forge's
// own UI, creating a project, reading a receipt) is Forge work. Calls made by
// the Forge's own scheduled maintenance clients are Forge work too, even when
// they touch a project's Task (e.g. keeping its preview alive).
//
// Classification only: it never grants, revokes or changes any authority.
import {ORCHESTRATOR_TOOLS} from './forge-contract.mjs';

export const FORGE_ACTIVITY_SCOPE_PROJECT='project';
export const FORGE_ACTIVITY_SCOPE_FORGE='forge';

// MCP clientInfo.name sent by the Forge's own scheduled helpers.
export const FORGE_MAINTENANCE_CLIENTS=Object.freeze(['forge-preview-supervisor','forge-host-watchdog']);
const MAINTENANCE=new Set(FORGE_MAINTENANCE_CLIENTS);
const CLIENT=/^[A-Za-z0-9._-]{1,60}$/;

const KNOWN=new Set(ORCHESTRATOR_TOOLS.map(tool=>tool.operation).filter(op=>/^[a-z_]{2,80}$/.test(op)));
const PROJECT_SCOPED=new Set(ORCHESTRATOR_TOOLS.filter(tool=>
  Object.hasOwn(tool.inputSchema?.properties??{},'projectId')).map(tool=>tool.operation));

// Catalog operations that act on the Forge itself (no projectId in input).
export const FORGE_INSTANCE_OPERATIONS=Object.freeze(
  [...KNOWN].filter(operation=>!PROJECT_SCOPED.has(operation)).sort());

export function forgeActivityClient(value){
  return typeof value==='string'&&CLIENT.test(value)?value:null;
}

export function isForgeMaintenanceClient(value){
  return MAINTENANCE.has(forgeActivityClient(value));
}

// Scope of a recorded action. Unknown operations keep the historical project
// attribution rather than guessing.
export function ownerActionScope({operation,client=null}={}){
  if(isForgeMaintenanceClient(client))return FORGE_ACTIVITY_SCOPE_FORGE;
  const op=String(operation??'').replace(/^forge_/,'');
  if(!KNOWN.has(op))return FORGE_ACTIVITY_SCOPE_PROJECT;
  return PROJECT_SCOPED.has(op)?FORGE_ACTIVITY_SCOPE_PROJECT:FORGE_ACTIVITY_SCOPE_FORGE;
}

// SQLite expression for the scope of a stored forge.owner_action.recorded
// payload. Events written before the scope existed are classified by their
// operation, so the old history is separated without being rewritten.
export function ownerActionScopeSql(payloadColumn='e.payload'){
  const list=FORGE_INSTANCE_OPERATIONS.map(op=>`'${op}'`).join(',');
  return `COALESCE(json_extract(${payloadColumn},'$.scope'),`+
    `CASE WHEN json_extract(${payloadColumn},'$.operation') IN (${list}) THEN 'forge' ELSE 'project' END)`;
}
