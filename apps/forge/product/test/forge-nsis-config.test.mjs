import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const productRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(productRoot, 'package.json'), 'utf8'));

test('T-NSIS-0a: build.win.target has portable first and nsis, both x64', () => {
  const targets = manifest.build.win.target;
  assert.equal(targets.length, 2);
  assert.equal(targets[0].target, 'portable');
  assert.deepEqual(targets[0].arch, ['x64']);
  assert.equal(targets[1].target, 'nsis');
  assert.deepEqual(targets[1].arch, ['x64']);
});

test('T-NSIS-0b: build.nsis is exactly the pinned object', () => {
  assert.deepEqual(manifest.build.nsis, {
    oneClick: true,
    perMachine: false,
    artifactName: 'OrdaX-Forge-${version}-setup.exe',
    installerIcon: 'build/installerIcon.ico',
    uninstallerIcon: 'build/uninstallerIcon.ico',
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'OrdaX Forge',
    runAfterFinish: true,
    deleteAppDataOnUninstall: false
  });
});

test('T-NSIS-0c: build:win builds portable and nsis', () => {
  assert.equal(manifest.scripts['build:win'], 'electron-builder --win portable nsis');
});

test('T-NSIS-0d: artifactName and appId are pinned', () => {
  assert.equal(manifest.build.win.artifactName, 'OrdaX-Forge-${version}.exe');
  assert.equal(manifest.build.appId, 'br.com.ordax.forge');
});

test('T-NSIS-0e: installerIcon/uninstallerIcon point at existing files (or both keys absent)', () => {
  const nsis = manifest.build.nsis;
  for (const key of ['installerIcon', 'uninstallerIcon']) {
    if (key in nsis) {
      assert.ok(
        fs.existsSync(path.join(productRoot, nsis[key])),
        key + ' points at a missing file: ' + nsis[key]
      );
    }
  }
});
