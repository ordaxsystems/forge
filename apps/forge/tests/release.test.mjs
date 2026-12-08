import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateProductVersion } from '../lib/version-policy.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(root, '..', '..');
const version = JSON.parse(fs.readFileSync(path.join(root, 'product-version.json'), 'utf8'));
const workflow = fs.readFileSync(path.join(repo, '.github', 'workflows', 'forge-release.yml'), 'utf8');
const installDoc = fs.readFileSync(path.join(root, 'docs', 'RELEASE-INSTALL-UPGRADE.md'), 'utf8');

test('first distributed release is coherent: flag on, real release date', () => {
  const checked = validateProductVersion(version);
  assert.equal(checked.distributionEnabled, true);
  assert.match(checked.releaseDate, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(Number.isNaN(Date.parse(checked.releaseDate)), false);
  assert.equal(checked.channel, 'alpha');
});

test('release workflow builds the portable artifact and drafts, never publishes', () => {
  assert.match(workflow, /push:\s*\n\s*tags:\s*\n\s*- 'v0\.2\.0-alpha\.\*'/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /release_tag:/);
  assert.match(workflow, /create_draft_release:/);
  assert.match(workflow, /ref: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.release_tag \|\| github\.ref_name \}\}/);
  assert.match(workflow, /forge-ci-tmp/);
  assert.match(workflow, /permissions:\s*\n\s*contents: write/);
  assert.match(workflow, /npm run build:win --prefix apps\/forge\/product/);
  assert.match(workflow, /run-packaged-orchestration-e2e\.cjs/);
  assert.match(workflow, /SHA256SUMS\.txt/);
  assert.match(workflow, /gh release create/);
  assert.match(workflow, /--draft/);
  assert.doesNotMatch(workflow, /--latest/);
  assert.doesNotMatch(workflow, /gh release edit/);
  assert.doesNotMatch(workflow, /action-gh-release/);
});

test('install and upgrade path is documented for the portable release', () => {
  for (const required of ['%LOCALAPPDATA%\\OrdaX\\Forge', 'SHA256SUMS', 'SmartScreen', 'portátil']) {
    assert.ok(installDoc.includes(required), required);
  }
  assert.match(installDoc, /0\.2\.0-alpha\.51/);
});
