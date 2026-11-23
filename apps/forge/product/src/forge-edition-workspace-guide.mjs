import fs from 'node:fs';
import path from 'node:path';
import {parseEditionManifest} from './forge-edition-config.mjs';

// Pure navigation pointers; this document NEVER duplicates lifecycle state,
// claims release readiness, checks Git permissions or grants MCP capabilities.
const SCHEMA='forge.edition.workspace-guide/2';
const SAFE_ID=/^[a-z][a-z0-9-]{1,39}$/;
const SAFE_PATH=/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/;
const DISALLOWED=new Set(['.','..']);
const EXACT=(value,keys,scope)=>{
  if(!value||typeof value!=='object'||Array.isArray(value)||
    Object.keys(value).sort().join('|')!==[...keys].sort().join('|'))
    throw Error('forge_workspace_guide_invalid_'+scope);
};
const plain=(value,max,scope)=>{
  if(typeof value!=='string'||value.length<3||value.length>max||
    value.trim()!==value||/[\x00-\x1f\x7f]/.test(value))
    throw Error('forge_workspace_guide_invalid_'+scope);
  return value;
};
const sourcePath=value=>{
  if(typeof value!=='string'||value.length>190||!SAFE_PATH.test(value)||
     value.split('/').some(part=>DISALLOWED.has(part)||part.startsWith('.')))
    throw Error('forge_workspace_guide_invalid_source_path');
  return value;
};
export function parseForgeEditionWorkspaceGuide(value,edition){
  const owner=parseEditionManifest(edition);
  EXACT(value,['schema','editionId','heading','summary','sections','workflow'],'root');
  if(value.schema!==SCHEMA||value.editionId!==owner.id)
    throw Error('forge_workspace_guide_edition_mismatch');
  plain(value.heading,100,'heading');
  plain(value.summary,320,'summary');
  if(!Array.isArray(value.sections)||value.sections.length<1||value.sections.length>8)
    throw Error('forge_workspace_guide_sections_invalid');
  const seen=new Set();
  const sections=value.sections.map(section=>{
    EXACT(section,['id','title','description','sources'],'section');
    if(typeof section.id!=='string'||!SAFE_ID.test(section.id)||seen.has(section.id))
      throw Error('forge_workspace_guide_duplicate_section');
    seen.add(section.id);
    plain(section.title,76,'section_title');
    plain(section.description,250,'section_description');
    if(!Array.isArray(section.sources)||section.sources.length<1||section.sources.length>6)
      throw Error('forge_workspace_guide_sources_invalid');
    const local=new Set();
    const sources=section.sources.map(source=>{
      EXACT(source,['label','path','kind'],'source');
      if(source.kind!=='file'&&source.kind!=='directory')
        throw Error('forge_workspace_guide_invalid_source_kind');
      plain(source.label,90,'source_label');
      const resolved=sourcePath(source.path);
      if(local.has(resolved))throw Error('forge_workspace_guide_duplicate_source');
      local.add(resolved);
      return Object.freeze({label:source.label,path:resolved,kind:source.kind});
    });
    return Object.freeze({id:section.id,title:section.title,
      description:section.description,sources:Object.freeze(sources)});
  });
  // User-owned operating rules are presentation/protocol data, not grants.
  // One edition file supplies App, remote MCP context and continuation handoff.
  EXACT(value.workflow,['title','summary','steps'],'workflow');
  plain(value.workflow.title,90,'workflow_title');
  plain(value.workflow.summary,320,'workflow_summary');
  if(!Array.isArray(value.workflow.steps)||value.workflow.steps.length<2||
     value.workflow.steps.length>6)
    throw Error('forge_workspace_guide_workflow_steps_invalid');
  const stepIds=new Set();
  const steps=value.workflow.steps.map(step=>{
    EXACT(step,['id','title','description'],'workflow_step');
    if(typeof step.id!=='string'||!SAFE_ID.test(step.id)||stepIds.has(step.id))
      throw Error('forge_workspace_guide_workflow_step_duplicate');
    stepIds.add(step.id);
    plain(step.title,90,'workflow_step_title');
    plain(step.description,320,'workflow_step_description');
    return Object.freeze({id:step.id,title:step.title,description:step.description});
  });
  const workflow=Object.freeze({title:value.workflow.title,
    summary:value.workflow.summary,steps:Object.freeze(steps)});
  return Object.freeze({schema:SCHEMA,editionId:owner.id,heading:value.heading,
    summary:value.summary,sections:Object.freeze(sections),workflow});
}
export function loadForgeEditionWorkspaceGuide(repoRoot,edition){
  const owner=parseEditionManifest(edition);
  if(typeof repoRoot!=='string'||!path.isAbsolute(repoRoot))
    throw Error('forge_workspace_guide_root_required');
  const folder=path.join(repoRoot,'editions',owner.id);
  const file=path.join(folder,'workspace.json');
  if(!fs.existsSync(file))return null;
  if(!fs.lstatSync(file).isFile()||fs.lstatSync(file).isSymbolicLink())
    throw Error('forge_workspace_guide_file_invalid');
  return parseForgeEditionWorkspaceGuide(JSON.parse(fs.readFileSync(file,'utf8')),owner);
}
