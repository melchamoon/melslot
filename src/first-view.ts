/** One lost picture must not lock the player out for longer than this. */
const patience = 20000;

/** The pictures that the browser is about to paint inside an element. */
function picturesIn(root: Element) {
  const urls = new Set<string>();
  const visit = (node: Element) => {
    for (const part of [undefined, "::before", "::after"]) {
      const { display, content, backgroundImage, maskImage } = getComputedStyle(
        node,
        part,
      );
      if (!part && display === "none") return;
      if (part && content === "none") continue;
      const layers = backgroundImage + maskImage;
      for (const [, url] of layers.matchAll(/url\("(.+?)"\)/g)) urls.add(url);
    }
    if (node instanceof HTMLImageElement && node.currentSrc)
      urls.add(node.currentSrc);
    for (const child of node.children) visit(child);
  };
  visit(root);
  return urls;
}

/** Waits until the first view can be painted whole, without an empty glass. */
export async function firstView(root: Element, canvas?: Promise<void>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await new Promise<void>((resolve) => {
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(resolve, patience);
    };
    wait();
    const pictures = [...picturesIn(root)].map(async (url) => {
      const picture = new Image();
      picture.src = url;
      // A picture that fails to load leaves its place empty, as it always has.
      await picture.decode().catch(() => undefined);
      wait();
    });
    void Promise.allSettled([...pictures, canvas]).then(() => resolve());
  });
  clearTimeout(timer);
}
