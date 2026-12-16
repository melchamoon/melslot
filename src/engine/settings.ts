export const settings = [1, 2, 3, 4, 5, 6] as const;
export type Setting = (typeof settings)[number];

export function isSetting(value: unknown): value is Setting {
  return settings.some((setting) => setting === value);
}
