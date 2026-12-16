export const settings = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export type Setting = (typeof settings)[number];

export function isSetting(value: unknown): value is Setting {
  return settings.some((setting) => setting === value);
}

// Calibrated with the full game simulator for about 50% ceiling arrivals.
export const settingZeroNormalScale = 0.86;
export function standardSetting(setting: Setting) {
  return setting === 0 ? 1 : setting === 7 ? 6 : setting;
}
