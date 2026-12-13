import type { Flag, Random, Outcome, Attack, GameState } from "./types.ts";
// Award rolls are decided on the lever. PUSH only reveals them and never
// debits medals, advances the game, or changes the result on reload.
export function blueNote(r: number) {
  if (r < 0.001) return 500;
  if (r < 0.0052) return 300;
  if (r < 0.0352) return 100;
  if (r < 0.1352) return 70;
  return 50;
}
export function soloFor(
  bonus: Outcome,
  force: Flag | "",
  rng: Random,
): Attack | null {
  if (bonus === "blue")
    return {
      kind: "blue",
      step: 0,
      notes: Array.from({ length: 7 }, () => blueNote(rng())),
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
  return { kind: "double", step: 0, notes: [amount] };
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
