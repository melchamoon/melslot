type Fences = Pick<
  WebGL2RenderingContext,
  | "SIGNALED"
  | "SYNC_GPU_COMMANDS_COMPLETE"
  | "SYNC_STATUS"
  | "deleteSync"
  | "fenceSync"
  | "flush"
  | "getSyncParameter"
  | "isContextLost"
>;

/** Looks at a fence before the driver counts as busy. */
const prompt = 3;
/** Prompt answers in a row. A single one may fall between two busy spells. */
const calm = 4;
/** Looks before the wait ends anyway, about ten seconds. */
const patience = 600;

/**
 * Waits until the driver answers at once. The page and all of its canvases
 * share one queue there. A question like whether a program is linked would hold
 * the page until everything before it is drawn, a fence only reports it.
 */
export async function idle(
  gl: Fences,
  turn = () => new Promise<unknown>((resolve) => setTimeout(resolve, 16)),
) {
  let looks = 0;
  for (let prompts = 0; prompts < calm && looks < patience;) {
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!sync) return;
    gl.flush();
    const asked = looks;
    do {
      await turn();
      looks++;
    } while (
      looks < patience &&
      !gl.isContextLost() &&
      gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED
    );
    gl.deleteSync(sync);
    if (gl.isContextLost()) return;
    prompts = looks - asked <= prompt ? prompts + 1 : 0;
  }
}
