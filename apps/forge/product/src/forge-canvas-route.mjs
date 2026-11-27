// Canvas navigation is a pathname, never an arbitrary URL, query or credential.
export function isForgeCanvasRoute(value){
  return typeof value==='string'&&value.length<=240&&value.trim()===value&&
    /^\/(?:[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/?)?$/.test(value);
}
