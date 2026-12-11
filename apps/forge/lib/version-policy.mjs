import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/;
const CHANNELS = new Set(['alpha','beta','rc','stable']);
const RELEASE_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateProductVersion(input) {
  assert.ok(input && typeof input === 'object' && !Array.isArray(input), 'invalid_product_version');
  assert.equal(input.$schema, 'ordax.orchestrator-lab-product-version/1');
  assert.equal(typeof input.version, 'string');
  const match = SEMVER.exec(input.version);
  assert.ok(match, 'invalid_product_semver');
  assert.ok(CHANNELS.has(input.channel), 'invalid_product_channel');
  assert.equal(input.channel, match[4] || 'stable', 'version_channel_mismatch');
  // Distribution and release date move together: lab builds stay
  // undistributed with no release date; a distributed build must name
  // the date of its first release. Any other combination fails closed.
  assert.ok(
    (input.distributionEnabled === false && input.releaseDate === null) ||
    (input.distributionEnabled === true && typeof input.releaseDate === 'string' &&
      RELEASE_DATE.test(input.releaseDate) && !Number.isNaN(Date.parse(input.releaseDate))),
    'invalid_distribution_release_pair'
  );
  assert.equal(typeof input.name, 'string');
  assert.ok(input.name.length > 0 && input.name.length <= 120, 'invalid_version_title');
  assert.deepEqual(Object.keys(input).sort(), [
    '$schema','channel','distributionEnabled','name','releaseDate','version'
  ].sort(), 'unexpected_version_metadata');
  return Object.freeze({ ...input });
}

export function readProductVersion(root) {
  return validateProductVersion(JSON.parse(fs.readFileSync(
    path.join(root, 'product-version.json'), 'utf8'
  )));
}

export function assertBootstrapVersion(root, manifest) {
  const product = readProductVersion(root);
  assert.equal(manifest.version, product.version, 'bootstrap_product_version_mismatch');
  assert.equal(manifest.private, true, 'lab_bootstrap_must_remain_private');
  return product;
}

export function assertProductPackageVersion(root) {
  const product = readProductVersion(root);
  const manifest = JSON.parse(fs.readFileSync(
    path.join(root, 'product', 'package.json'), 'utf8'
  ));
  assert.equal(manifest.version, product.version, 'product_package_version_mismatch');
  return product;
}
