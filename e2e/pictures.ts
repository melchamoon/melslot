import type { Page } from "@playwright/test";

// The game fetches the other pictures of a place on its first paint. A lever
// pulled before one has arrived leaves the change to the next quiet lever.
export function pictureLoaded(page: Page, file: string) {
  return page.evaluate(
    async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
    },
    "./assets/" + file + ".jpg",
  );
}
