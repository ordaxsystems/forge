import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('shared Markdown tables keep cell words readable and can scroll when needed',()=>{
  const css=readFileSync(new URL('../desktop/ui.css',import.meta.url),'utf8');
  assert.match(css,/\.fd-markdown-table-scroll\{max-width:100%;overflow:auto;/);
  assert.match(css,/\.fd-markdown-table th,\.fd-markdown-table td\{[^}]*overflow-wrap:break-word;word-break:normal/);
  assert.match(css,/\.fd-markdown-table code\{white-space:nowrap;overflow-wrap:normal;word-break:normal/);
});
