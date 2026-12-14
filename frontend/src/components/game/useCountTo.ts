"use client";
/* A counter that ticks up to its new value instead of jumping: the half of a reward the eye
 * follows after the coins land. It only animates an INCREASE from a known value, so first
 * paint, a refetch that lowers the number and reduced motion all show the truth at once. */
import { useEffect, useRef, useState } from "react";
import { motionOk } from "./motion.ts";

export function useCountTo(value: number | null, opts: { delay?: number; duration?: number } = {}): number | null {
  const { delay = 420, duration = 900 } = opts;
  const [shown, setShown] = useState(value);
  const from = useRef(value);

  useEffect(() => {
    const start = from.current;
    from.current = value;
    if (value === null || start === null || value <= start || !motionOk()) {
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / duration));
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, delay, duration]);

  return shown;
}
