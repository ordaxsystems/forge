import {ORCHESTRATOR_TOOLS} from './forge-contract.mjs';

// Renderer is a view and a narrow human-operated data editor, not an execution
// authority. Forge MCP remains the sole caller of model, task effect and
// terminal operations. These mutations only persist user-edited records.
export const PASSIVE_UI_STORAGE_OPERATIONS=Object.freeze([
  'project_create','project_quick_create','mission_create','project_rename',
  'project_repository_set',
  'work_create','work_batch_create','work_draft_set','work_dependency_set',
  'project_page_create','project_page_update','project_page_delete',
  'schedule_create','schedule_delete'
]);
const STORAGE=new Set(PASSIVE_UI_STORAGE_OPERATIONS);
// Dedicated editions may edit ONLY Forge-owned Pages as human-authored
// knowledge. Tasks, repository drafts, Git, processes, MCP claims, grants and
// external actions remain MCP-only. These are canonical Store CAS writes.
const DEDICATED_UI_PAGE_STORAGE=new Set(['project_page_create','project_page_update','project_page_delete']);
// Native repository reads are read-only, but remain MCP-ONLY. The passive
// renderer must not proxy them with a claimed Task lease from a GPT client.
const MCP_ONLY_READS=new Set(['repository_inspect','repository_files_list','repository_file_read']);
const TOOL_BY_OPERATION=new Map(ORCHESTRATOR_TOOLS.map(tool=>[tool.operation,tool]));
const TOOL_BY_NAME=new Map(ORCHESTRATOR_TOOLS.map(tool=>[tool.name,tool]));

export function assertPassiveUiOperation(operation,{dedicatedProject=false}={}) {
  const tool=TOOL_BY_OPERATION.get(operation);
  if(!tool)throw Error('forge_passive_ui_operation_unknown');
  // Dedicated editions remain passive for all Task, repository and external
  // effects. Pages are internal user-authored knowledge, never Task execution.
  if(MCP_ONLY_READS.has(operation))throw Error('forge_passive_app_mcp_only');
  if(dedicatedProject===true&&!tool.readOnly&&
     !DEDICATED_UI_PAGE_STORAGE.has(operation))
    throw Error('forge_dedicated_app_mcp_only');
  if(tool.readOnly||STORAGE.has(operation))return;
  throw Error('forge_passive_app_mcp_only');
}

export function assertPassiveUiMcpMessage(message) {
  // The renderer's protocol-conformance bridge may inspect MCP only. A
  // tools/call envelope must not bypass the native UI dispatch boundary.
  if(message?.method!=='tools/call')return;
  const tool=TOOL_BY_NAME.get(message?.params?.name);
  if(tool&&(!tool.readOnly||MCP_ONLY_READS.has(tool.operation)))
    throw Error('forge_passive_app_mcp_only');
}
