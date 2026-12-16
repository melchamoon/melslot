export const skillParts = [
  { label: "リプレイ", symbol: 6 },
  { label: "チェリー", symbol: 2 },
  { label: "スイカ", symbol: 4 },
  { label: "弱セッション目", symbol: 7 },
] as const;
export const parts = skillParts.map(({ label }) => label);
export const skillLevels = [0, 1, 2] as const;

export function baseSkills() {
  return skillParts.map(() => 0);
}

export function validSkills(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === skillParts.length &&
    value.every((level) => skillLevels.some((allowed) => allowed === level))
  );
}
