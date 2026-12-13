declare global {
  var melslotFiles: Record<string, string> | undefined;
}
// The standalone build provides object URLs. Web builds work at any subpath.
export function asset(path: string) {
  return globalThis.melslotFiles?.[path] ?? "./" + path;
}
