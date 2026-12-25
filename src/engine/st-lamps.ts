export const stLampParts = [
  { label: "リプレイ", symbol: 6 },
  { label: "チェリー", symbol: 2 },
  { label: "スイカ", symbol: 4 },
  { label: "弱セッション目", symbol: 7 },
] as const;
export const parts = stLampParts.map(({ label }) => label);
export const stLampLevels = [0, 1, 2] as const;

export function baseStLamps() {
  return stLampParts.map(() => 0);
}

export function validStLamps(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === stLampParts.length &&
    value.every((level) => stLampLevels.some((allowed) => allowed === level))
  );
}
