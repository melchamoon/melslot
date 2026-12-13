// The standalone build provides object URLs. Web builds work at any subpath.
export function asset(path) {
  return globalThis.melslotFiles?.[path] ?? "./" + path;
}
