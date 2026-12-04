import path from 'node:path';

// Windows realpathSync.native can return the extended-length namespace while
// Owner grants retain an ordinary drive/UNC path. Normalize representation
// only; callers must still perform lstat, realpath and physical-identity checks.
export function normalizeForgeWindowsPath(value) {
  const withoutExtendedPrefix=String(value)
    .replace(/^\\\\\?\\UNC\\/i,'\\\\')
    .replace(/^\\\\\?\\/,'');
  const normalized=path.win32.normalize(withoutExtendedPrefix);
  const root=path.win32.parse(normalized).root;
  return (normalized.length>root.length?normalized.replace(/[\\/]+$/,''):normalized).toLowerCase();
}

export function sameForgePhysicalPath(a,b,platform=process.platform) {
  return platform==='win32'
    ?normalizeForgeWindowsPath(a)===normalizeForgeWindowsPath(b)
    :path.resolve(a)===path.resolve(b);
}
