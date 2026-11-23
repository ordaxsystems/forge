// One shared GitHub repository identity boundary for Forge-native Owner ports.
// A Git origin proves identity only; it never proves file, Git or process grants.
// Hosted GitHub is the supported remote until provider adapters are designed.
const OWNER=/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/;
const REPOSITORY=/^[a-z0-9_.-]{1,100}$/;
const REMOTE=/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([^\s?#]+)$/i;

export const FORGE_GITHUB_REPOSITORY_SCHEMA_PATTERN='^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?/[a-z0-9_.-]{1,100}$';

export function canonicalForgeGitHubRepository(value){
  if(typeof value!=='string'||value.length<3||value.length>142||
     value.trim()!==value||value.includes('%'))return null;
  const parts=value.split('/');
  if(parts.length!==2||!OWNER.test(parts[0])||!REPOSITORY.test(parts[1])||
     parts[1]==='.'||parts[1]==='..'||parts[1].endsWith('.git')||
     parts[1].startsWith('.'))return null;
  return value;
}

export function canonicalForgeGitHubRemote(value){
  if(typeof value!=='string'||value.length<18||value.length>350||
     value.trim()!==value||value.includes('%'))return null;
  const match=REMOTE.exec(value);
  if(!match)return null;
  const repo=match[1].endsWith('.git')?match[1].slice(0,-4):match[1];
  return canonicalForgeGitHubRepository(repo.toLowerCase());
}
