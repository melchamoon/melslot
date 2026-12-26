export const settings = [0, 1, 2, 3, 4, 5, 6, 7] as const;
export type Setting = (typeof settings)[number];

export function isSetting(value: unknown): value is Setting {
  return settings.some((setting) => setting === value);
}

// Setting 0 retains the frequency of normal-play practice and high stages.
export const settingZeroNormalScale = 0.86;
export function standardSetting(setting: Setting) {
  return setting === 0 ? 1 : setting === 7 ? 6 : setting;
}

// Keep the actual setting for role draws, normal play and counters.
export function bonusSetting(setting: Setting) {
  return setting === 0 ? 6 : setting;
}
