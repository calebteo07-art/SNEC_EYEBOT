/* The staff room charts' arithmetic, pure so tests/staffroom_logic.mjs runs it in Node. */

/** The axis: nearest tens around the data with a little air, inside 0–100. */
export function fitAxis(values: number[]): [number, number] {
  if (values.length === 0) return [0, 100];
  let lo = Math.max(0, Math.floor((Math.min(...values) - 6) / 10) * 10);
  let hi = Math.min(100, Math.ceil((Math.max(...values) + 6) / 10) * 10);
  if (hi - lo < 20) { lo = Math.max(0, lo - 10); hi = Math.min(100, hi + 10); }
  return [lo, hi];
}

/** Runs of consecutive non-null indices: each is one stretch of line. */
export function runsOf(values: (number | null)[]): number[][] {
  const runs: number[][] = [];
  let cur: number[] = [];
  values.forEach((v, i) => {
    if (v === null) { if (cur.length) runs.push(cur); cur = []; }
    else cur.push(i);
  });
  if (cur.length) runs.push(cur);
  return runs;
}
