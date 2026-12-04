import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {normalizeForgeWindowsPath,sameForgePhysicalPath} from '../src/forge-path-identity.mjs';

test('Win32 extended-length drive paths compare to ordinary Owner paths',()=>{
  const normal='C:\\Users\\ordax\\Documents\\GitHub\\ordax-os';
  const extended='\\\\?\\C:\\Users\\ordax\\Documents\\GitHub\\ordax-os';
  assert.equal(normalizeForgeWindowsPath(extended),normalizeForgeWindowsPath(normal));
  assert.equal(sameForgePhysicalPath(extended,normal,'win32'),true);
  assert.equal(sameForgePhysicalPath(extended,'D:\\repo','win32'),false);
});

test('Win32 extended UNC paths preserve the server/share boundary',()=>{
  const normal='\\\\server\\share\\repo';
  const extended='\\\\?\\UNC\\server\\share\\repo';
  assert.equal(normalizeForgeWindowsPath(extended),normalizeForgeWindowsPath(normal));
  assert.equal(sameForgePhysicalPath(extended,normal,'win32'),true);
  assert.equal(sameForgePhysicalPath(extended,'\\\\server\\other\\repo','win32'),false);
});

test('normalization does not collapse filesystem roots or resolve symlink authority',()=>{
  assert.equal(normalizeForgeWindowsPath('C:\\'), 'c:\\');
  assert.equal(normalizeForgeWindowsPath('\\\\?\\C:\\'), 'c:\\');
  assert.notEqual(normalizeForgeWindowsPath('C:\\repo-a'),normalizeForgeWindowsPath('C:\\repo-b'));
  assert.equal(sameForgePhysicalPath(path.resolve('.'),path.resolve('.'),'linux'),true);
});
