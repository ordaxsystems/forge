import test from 'node:test';
import assert from 'node:assert/strict';
import {
  withForjadorMcpMention,withProviderMcpMention,mentionWasRequested,
  providerMcpMention,FORJADOR_MCP_MENTION
} from '../src/provider-mcp-mention.mjs';
import {buildProjectContinuationPacket} from '../src/continuation-context.mjs';

test('Forjador and independent GPT Works use the single OrdaX MCP app without fabricating a grant',()=>{
  assert.equal(FORJADOR_MCP_MENTION,'@ordax-mcp');
  for(const authorSource of ['orchestrator','human']){
    assert.equal(withForjadorMcpMention('Crie um site',{authorSource}),'Crie um site');
    assert.equal(withForjadorMcpMention('  Crie um site \n',{authorSource}),'  Crie um site \n');
  }
  assert.equal(providerMcpMention(),'@ordax-mcp');
  assert.equal(withProviderMcpMention('Crie um site'),'Crie um site\n\n@ordax-mcp');
  assert.equal(withProviderMcpMention('Use @ordax-mcp'),'Use @ordax-mcp');
  assert.equal(mentionWasRequested('A??o @ordax-mcp'),true);
  assert.equal(mentionWasRequested('somente ordax-mcp'),false);
  assert.equal(mentionWasRequested('Use @forge-mcp'),false);
  assert.throws(()=>mentionWasRequested('Use @forge-mcp','forge-mcp'),/provider_mcp_app_invalid/);
});

test('historical Forge MCP text remains readable while new retired-app requests fail closed',()=>{
  const current=withForjadorMcpMention('continue');
  const packet=buildProjectContinuationPacket({
    title:'Projeto',request:current,totalMessageCount:2,
    recentMessages:[
      {id:'m1',role:'user',content:'Use @forge-mcp para inspecionar o projeto.'},
      {id:'m2',role:'assistant',content:'Estado hist?rico registrado.'}
    ]
  });
  assert.match(packet.prompt,/@forge-mcp/,'historical records remain readable');
  assert.match(packet.prompt,/Pedido atual:\ncontinue/);
  assert.throws(()=>withForjadorMcpMention('continue usando @forge-mcp'),/provider_mcp_app_conflict/);
  assert.throws(()=>withProviderMcpMention('continue usando @forge-mcp'),/provider_mcp_app_conflict/);
});

test('the single canonical mention never authorizes execution and rejects the retired Forge app',()=>{
  const text=withForjadorMcpMention('Use @ordax-mcp para consultar o projeto');
  assert.equal(mentionWasRequested(text),true);
  assert.doesNotMatch(text,/grant=|authorized=true/);
  assert.throws(()=>providerMcpMention('forge-mcp'),/provider_mcp_app_invalid/);
  assert.throws(()=>withForjadorMcpMention('Use @forge-mcp'),/provider_mcp_app_conflict/);
  assert.throws(()=>withProviderMcpMention('Use @forge-mcp'),/provider_mcp_app_conflict/);
});
