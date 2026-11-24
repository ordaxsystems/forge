import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORGE_NODE_REMOTE_MCP_OPERATIONS,
  FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS,
  FORGE_NODE_NATIVE_REMOTE_MCP_OPERATIONS
} from '../src/forge-remote-mcp-owner.mjs';
import {dedicatedForgeMcpOperations} from '../src/forge-dedicated-project.mjs';

const docs=['repository_document_open','repository_document_apply',
  'repository_document_list','repository_document_snapshot',
  'repository_document_events','repository_document_save'];
// Use a valid dedicated-project binding, not an unrelated empty session.
const fakeStore={
  getWorkspaceSession:()=>({id:'session_fixture',metadata:{
    forgeDedicatedProject:{schema:'forge.dedicated-project/2',key:'acheguese',
      editionId:'acheguese',projectId:'project_fixture',name:'Achegue-se',
      primaryRepository:'washingtonmsdj/acheguese'}
  }}),
  db:{prepare:()=>({get:()=>({id:'project_fixture',name:'Achegue-se'})})}
};

test('Shared editor is advertised by the real Node edition Owner catalogue and not by an unapproved Node host',()=>{
  for(const op of docs){
    assert.equal(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes(op),true,op);
    assert.equal(FORGE_NODE_NATIVE_REMOTE_MCP_OPERATIONS.includes(op),true,op);
  }
  for(const op of ['repository_document_open','repository_document_apply','repository_document_save'])
    assert.equal(FORGE_NODE_REMOTE_MCP_OPERATIONS.includes(op),false,op);
  assert.equal(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('app_ui_click'),false);
});

test('Document mutations require actual Owner ports, while recovered drafts stay readable offline',()=>{
  const ops=FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS;
  const none=dedicatedForgeMcpOperations(fakeStore,ops,{
    repositoryReadPortAvailable:false,repositoryWritePortAvailable:false
  });
  for(const op of ['repository_document_open','repository_document_apply','repository_document_save'])
    assert.equal(none.includes(op),false,op);
  for(const op of ['repository_document_list','repository_document_snapshot','repository_document_events'])
    assert.equal(none.includes(op),true,op);
  const read=dedicatedForgeMcpOperations(fakeStore,ops,{
    repositoryReadPortAvailable:true,repositoryWritePortAvailable:false
  });
  assert.equal(read.includes('repository_document_open'),true);
  assert.equal(read.includes('repository_document_apply'),true);
  assert.equal(read.includes('repository_document_save'),false);
  const full=dedicatedForgeMcpOperations(fakeStore,ops,{
    repositoryReadPortAvailable:true,repositoryWritePortAvailable:true
  });
  assert.equal(full.includes('repository_document_save'),true);
});

test('Dedicated MCP-first catalog excludes retired provider proposal controls',()=>{
  assert.equal(FORGE_NODE_EDITION_OWNER_REMOTE_MCP_OPERATIONS.includes('proposals_list'),false);
  const ops=dedicatedForgeMcpOperations(fakeStore,['proposals_list','autonomous_dialogue_status','work_claim','project_activity']);
  assert.deepEqual(ops,['work_claim','project_activity']);
});
