import fs from 'node:fs';
import path from 'node:path';

const EDITION_SCHEMA = 'forge.edition/1';
const MCP_IMPL = 'forge-mcp';
const MODE = 'shared-code-isolated-state';
const CAPABILITY_KEYS = ['workbench','remoteMcp','localUserNotes','remoteFileWrite','appUiInspect'];
const ID_RE = /^[a-z][a-z0-9-]{1,39}$/;
const REPO_RE = /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_.-]{1,100}$/;
const FILE_RE = /^[a-z][a-z0-9-]*\.sqlite$/;
const PROFILE_RE = /^[a-z][a-z0-9-]{1,63}$/;

function exactKeys(record, keys, at) {
  if (!record || typeof record !== 'object' || Array.isArray(record))
    throw new Error('forge_edition_invalid_' + at);
  const actual = Object.keys(record).sort();
  if (actual.join('|') !== [...keys].sort().join('|'))
    throw new Error('forge_edition_invalid_' + at + '_fields');
}
function requiredString(value, pattern, name) {
  if (typeof value !== 'string' || !pattern.test(value))
    throw new Error('forge_edition_invalid_' + name);
  return value;
}

/**
 * Edition metadata is declarative only; it cannot grant filesystem, Git,
 * terminal, provider or Runtime authority. The MCP must verify every action
 * against its real client, project, device and current grants.
 */
export function parseEditionManifest(value) {
  exactKeys(value, ['$schema','id','label','primaryRepository','profile','mcp','integration','project','capabilities'], 'root');
  if (value.$schema !== EDITION_SCHEMA) throw new Error('forge_edition_schema_unsupported');
  requiredString(value.id, ID_RE, 'id');
  if (typeof value.label !== 'string' || value.label.length < 3 ||
      value.label.length > 64 || value.label.trim() !== value.label)
    throw new Error('forge_edition_invalid_label');
  requiredString(value.primaryRepository, REPO_RE, 'repository');
  exactKeys(value.project, ['name','coordinator','description','mission'], 'project');
  for (const [key, limit] of [['name',70],['coordinator',90],['description',320],['mission',320]]) {
    const text=value.project[key];
    if(typeof text!=='string'||text.length<3||text.length>limit||
       text.trim()!==text||/[\x00-\x1f\x7f]/.test(text))
      throw Error('forge_edition_invalid_project_'+key);
  }
  exactKeys(value.profile, ['key','databaseFile'], 'profile');
  requiredString(value.profile.key, PROFILE_RE, 'profile_key');
  requiredString(value.profile.databaseFile, FILE_RE, 'database_file');
  exactKeys(value.mcp, ['implementation','mode'], 'mcp');
  if (value.mcp.implementation !== MCP_IMPL || value.mcp.mode !== MODE)
    throw new Error('forge_edition_mcp_must_be_shared');
  exactKeys(value.integration, ['adapter','status'], 'integration');
  requiredString(value.integration.adapter, ID_RE, 'adapter');
  if (value.integration.status !== 'cutover-pending' &&
      value.integration.status !== 'validated')
    throw new Error('forge_edition_invalid_integration_status');
  exactKeys(value.capabilities, CAPABILITY_KEYS, 'capabilities');
  for (const key of CAPABILITY_KEYS) {
    if (typeof value.capabilities[key] !== 'boolean')
      throw new Error('forge_edition_invalid_capabilities');
  }
  return Object.freeze({
    ...value,
    profile: Object.freeze({...value.profile}),
    mcp: Object.freeze({...value.mcp}),
    integration: Object.freeze({...value.integration}),
    capabilities: Object.freeze({...value.capabilities}),
    project: Object.freeze({...value.project})
  });
}

export function loadEditionRegistry(repoRoot) {
  if (typeof repoRoot !== 'string' || !path.isAbsolute(repoRoot))
    throw new Error('forge_edition_root_absolute_required');
  const editionsRoot = path.join(repoRoot, 'editions');
  const entries = fs.readdirSync(editionsRoot, {withFileTypes:true});
  if (entries.length === 0) throw new Error('forge_edition_registry_empty');
  const profiles = [];
  const ids = new Set();
  const keys = new Set();
  const databases = new Set();
  for (const entry of entries) {
    if (!entry.isDirectory() || !ID_RE.test(entry.name))
      throw new Error('forge_edition_registry_unexpected_entry');
    const file = path.join(editionsRoot, entry.name, 'edition.json');
    if (!fs.lstatSync(file).isFile()) throw new Error('forge_edition_manifest_must_be_file');
    const profile = parseEditionManifest(JSON.parse(fs.readFileSync(file, 'utf8')));
    if (profile.id !== entry.name) throw new Error('forge_edition_directory_mismatch');
    if (ids.has(profile.id) || keys.has(profile.profile.key) ||
        databases.has(profile.profile.databaseFile))
      throw new Error('forge_edition_storage_collision');
    ids.add(profile.id);
    keys.add(profile.profile.key);
    databases.add(profile.profile.databaseFile);
    profiles.push(profile);
  }
  return Object.freeze(profiles.sort((a,b)=>a.id.localeCompare(b.id)));
}

export function resolveEdition(repoRoot, editionId) {
  requiredString(editionId, ID_RE, 'id');
  const profile = loadEditionRegistry(repoRoot).find(p=>p.id===editionId);
  if (!profile) throw new Error('forge_edition_not_registered');
  return profile;
}
