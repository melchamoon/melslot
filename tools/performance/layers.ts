/** Estimates how much the compositor paints to assemble one frame. */
import { field, type TraceEvent } from "./trace.ts";

export interface Assembly {
  /** Painted pixels of every pass, in full screens. */
  screens: number;
  passes: number;
  /** Screens painted by each kind of pass. */
  extra: [string, number][];
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/** Area of a four-cornered shape given as x and y of every corner. */
export function area(corners: readonly number[]) {
  let twice = 0;
  for (let i = 0; i < corners.length; i += 2) {
    const next = (i + 2) % corners.length;
    twice += corners[i] * corners[next + 1] - corners[next] * corners[i + 1];
  }
  return Math.abs(twice) / 2;
}

export function assembly(snapshot: unknown): Assembly | undefined {
  const size = field(snapshot, "device_viewport_size");
  const screen = Number(field(size, "width")) * Number(field(size, "height"));
  const passes = list(field(snapshot, "frame", "render_passes"));
  if (!screen || !passes.length) return undefined;
  const extra = new Map<string, number>();
  let total = 0;
  for (const [i, pass] of passes.entries()) {
    let painted = 0;
    const modes = new Set<string>();
    for (const quad of list(field(pass, "quad_list"))) {
      const corners = list(
        field(quad, "visible_rect_as_target_space_quad"),
      ).map(Number);
      const filters = list(field(quad, "filters")).length;
      const backdrop = list(field(quad, "backdrop_filters")).length;
      painted += area(corners) * (1 + filters + backdrop * 2);
      if (filters) modes.add("filter");
      if (backdrop) modes.add("backdrop-filter");
    }
    for (const state of list(field(pass, "shared_quad_state_list"))) {
      const mode = String(field(state, "blend_mode"));
      if (mode === "DstIn") modes.add("mask");
      else if (mode !== "SrcOver" && mode !== "undefined") modes.add(mode);
    }
    painted /= screen;
    total += painted;
    if (i === passes.length - 1) continue;
    const [, , width, height] = list(field(pass, "output_rect")).map(Number);
    const kind = [...modes].toSorted().join("+") || "透過・切り抜き";
    const key = `${kind} ${Math.round(width)}×${Math.round(height)}`;
    extra.set(key, (extra.get(key) ?? 0) + painted);
  }
  return {
    screens: total,
    passes: passes.length,
    extra: [...extra].toSorted((a, b) => b[1] - a[1]).slice(0, 5),
  };
}

/** Reads every frame of a trace that holds a mark named "clock". */
export function assemblies(events: readonly TraceEvent[]) {
  const mark = events.find(
    ({ name, cat }) => name === "clock" && cat?.includes("blink.user_timing"),
  );
  if (!mark) return [];
  const start = Number(field(mark.args, "data", "startTime"));
  return events
    .filter(
      ({ name, pid }) =>
        name === "LayerTreeHostImpl:snapshot" && pid === mark.pid,
    )
    .flatMap(({ ts, args }) => {
      const one = assembly(field(args, "snapshot"));
      return one ? [{ ...one, at: start + (ts - mark.ts) / 1000 }] : [];
    });
}
