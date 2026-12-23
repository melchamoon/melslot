import { live } from "./scenes/live.ts";
import { encore } from "./scenes/encore.ts";
import { upper } from "./scenes/upper.ts";
import { stardust, ultramarine, comet } from "./scenes/songs.ts";
import { park } from "./scenes/park.ts";
import * as opening from "./scenes/bonus-start.ts";
import { session, superSession } from "./scenes/session.ts";
import { wagakki } from "./scenes/wagakki.ts";
import { bonusFixed, rushFixed, driveFixed } from "./scenes/fixed.ts";
import { practice } from "./scenes/practice.ts";
import { dualDrive } from "./scenes/dual-drive.ts";
import { retry } from "./scenes/retry.ts";
import type { Scene } from "./stage.ts";

/** Every title. The ones that come up most often get ready first. */
export const titles = {
  practice,
  stardust,
  ultramarine,
  comet,
  retry,
  session,
  bonusFixed,
  ...opening,
  park,
  live,
  encore,
  superSession,
  upper,
  wagakki,
  dualDrive,
  rushFixed,
  driveFixed,
} satisfies Record<string, Scene>;
export type TitleName = keyof typeof titles;
const isTitle = (name: string): name is TitleName =>
  Object.hasOwn(titles, name);
export const titleNames = Object.keys(titles).filter(isTitle);
