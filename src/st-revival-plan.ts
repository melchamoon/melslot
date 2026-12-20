export const revivalOptions = [
  ["rewind", "時間逆行"],
  ["encore", "アンコール！"],
  ["break", "画面破壊"],
  ["rescue", "メンバー救援"],
  ["pulse", "心音からの再始動"],
  ["all", "全員集合アンコール！"],
] as const;
export type Revival = (typeof revivalOptions)[number][0];
