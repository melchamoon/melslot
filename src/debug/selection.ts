// What the menu shows: the tab, an open sheet and choices that are not part of
// the save. It belongs to this browser tab and lasts through a reload.
type Part = Record<string, string>;
const key = "mel.debug.selection";
const parts = new Map<string, () => Partial<Part>>();

function read(): object {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(key) ?? "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}
let saved: object | undefined;

// Register how to read a part now, and get what it was before the reload.
// The strings are unchecked. Look them up instead of writing them to markup.
export function remembered(
  name: string,
  current: () => Partial<Part>,
): Partial<Part> {
  parts.set(name, current);
  saved ??= read();
  const part: unknown = Reflect.get(saved, name);
  if (!part || typeof part !== "object") return {};
  return Object.fromEntries(
    Object.entries(part).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

export function keepSelection() {
  let reset = false;
  const keep = () => {
    if (reset) return;
    try {
      const now = [...parts].map(([name, current]) => [name, current()]);
      sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(now)));
    } catch {
      // A blocked storage only loses the selection on a reload.
    }
  };
  window.addEventListener("pagehide", keep);
  // A phone may discard a page in the background without another event.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) keep();
  });
  return () => {
    reset = true;
    try {
      sessionStorage.removeItem(key);
    } catch {
      // A blocked menu store must not interrupt a successful game reset.
    }
  };
}
