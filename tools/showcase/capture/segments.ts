import release from "../release.json" with { type: "json" };

// The editor and recorder share one ordered manifest.
export const { programs, features } = release;
export const segments = [...programs, ...features];
export type Segment = (typeof segments)[number];
