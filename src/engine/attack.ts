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
function doubleFloor(role: Role) {
  if (role === "strong" || role === "middleCherry") return 500;
  if (role === "cherry" || role === "melon") return 300;
  return role === "chance" ? 250 : 200;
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
  if (bonus !== "double") return null;
  const r = rng();
  if (force === "countdown" || (!force && r < 0.001)) {
    const tier = rng();
    return {
      kind: "countdown",
      step: 0,
      notes: [tier < 0.05 ? 3000 : tier < 0.2 ? 2000 : 1000],
    };
  }
  const amount = r < 0.0024 ? 500 : r < 0.0248 ? 300 : r < 0.0447 ? 250 : 200;
  return {
    kind: "double",
    step: 0,
    notes: [Math.max(amount, doubleFloor(trigger))],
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
    double: [200, 250, 300, 500],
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
