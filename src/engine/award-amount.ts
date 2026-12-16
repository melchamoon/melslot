export function awardAmountTier(amount: number) {
  if (amount >= 300) return "large";
  if (amount >= 100) return "medium";
  return "small";
}
