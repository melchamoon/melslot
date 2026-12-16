import release from "../release.json" with { type: "json" };

// The editor and recorder share one ordered manifest.
const { programs, features } = release;
export { features };
export const segments = [...programs, ...features];
export type Segment = (typeof segments)[number];
