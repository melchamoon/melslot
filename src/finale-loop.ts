import { backgroundLoop } from "./background-video.ts";
import "./styles/finale-loop.css";

// The wide shot from behind the pair follows the close-up finale and loops
// under the remaining finale games.
export const finaleLoop = backgroundLoop(
  "finaleLoop",
  "assets/finale-loop.mp4",
);
