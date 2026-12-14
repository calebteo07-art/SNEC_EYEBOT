"use client";
/* Rule 3: an idle loop must stop when nobody can see it. Sets data-idle="paused" on the
 * element while it is off-screen or the tab is hidden; craft.css pauses the animation. */
import { useEffect, type RefObject } from "react";

export function useIdlePause(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let onScreen = true;
    const apply = () => {
      el.dataset.idle = onScreen && document.visibilityState === "visible" ? "running" : "paused";
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      apply();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", apply);
    apply();
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", apply);
    };
  }, [ref]);
}
