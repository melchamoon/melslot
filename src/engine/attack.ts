import type {
  Flag,
  Random,
  Outcome,
  Role,
  Attack,
  GameState,
} from "./types.ts";
// Award rolls are decided on the lever. PUSH only reveals them and never
// debits medals, advances the game, or changes the result on reload.
// Six backing notes have their own role rolls. The first note responds to
// the final HOLD game, including a missed symbol.
export function blueNote(r: number, role: Role) {
  if (role === "middleCherry") return 500;
  if (role === "strong") return r < 0.5 ? 500 : 300;
  if (role === "cherry" || role === "melon") return 100;
  if (role === "chance") return r < 0.5 ? 100 : 70;
  if (role === "replay" && r < 0.05) return 100;
  return r < 0.25 ? 70 : 50;
}
export function soloFor(
  bonus: Outcome,
  force: Flag | "",
  rng: Random,
  trigger: Role = "miss",
  nextRole: () => Role = () => "miss",
): Attack | null {
  if (bonus === "blue")
    return {
      kind: "blue",
      step: 0,
      notes: Array.from({ length: 7 }, (_, i) => {
        const role = i ? nextRole() : trigger;
        return blueNote(rng(), role);
      }),
    };
  // The extra track has its own direct preset and award. A double never
  // generates another amount roll, even in an older preselected story.
  if (bonus !== "double" || force !== "countdown") return null;
  const tier = rng();
  return {
    kind: "countdown",
    step: 0,
    notes: [tier < 0.05 ? 3000 : tier < 0.2 ? 2000 : 1000],
  };
}
export function total(solo: Attack) {
  return solo.notes.reduce((sum, v) => sum + v, 0);
}
export function tapNote(s: GameState) {
  const solo = s.attack;
  if (!solo) return 0;
  const amount = solo.notes[solo.step++];
  if (solo.step === solo.notes.length) {
    s.message = "合計 " + total(solo).toLocaleString("ja-JP") + " 枚！";
    s.attack = null;
  }
  return amount;
}
export function validAttack(attack: Attack | null) {
  const values = {
    blue: [50, 70, 100, 300, 500],
    countdown: [1000, 2000, 3000],
  };
  return (
    attack &&
    Object.hasOwn(values, attack.kind) &&
    Array.isArray(attack.notes) &&
    attack.notes.length === (attack.kind === "blue" ? 7 : 1) &&
    attack.notes.every((v) => values[attack.kind].includes(v)) &&
    Number.isInteger(attack.step) &&
    attack.step >= 0 &&
    attack.step < attack.notes.length
  );
}
