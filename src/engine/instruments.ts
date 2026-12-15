export const instruments = ["drum", "guitar"] as const;
export type Instrument = (typeof instruments)[number];

export function isInstrument(value: unknown): value is Instrument {
  return instruments.some((part) => part === value);
}
