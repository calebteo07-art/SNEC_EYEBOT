"use client";
/* DOM helpers for the tour overlay: resolve a step's anchor element (waiting for it to
   appear across route/animation transitions) and track its live viewport rect. */
import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/** Resolve the first selector that appears within `timeoutMs`; resolves null on timeout
    (the overlay then falls back to a centered card — a missing anchor never traps the user). */
export function waitForElement(selectors: string[], timeoutMs = 4000): Promise<HTMLElement | null> {
  const pick = (): HTMLElement | null => {
    for (const s of selectors) {
      const el = document.querySelector<HTMLElement>(s);
      if (el) return el;
    }
    return null;
  };
  return new Promise((resolve) => {
    const first = pick();
    if (first) return resolve(first);
    let done = false;
    const finish = (el: HTMLElement | null) => {
      if (done) return;
      done = true;
      obs.disconnect();
      clearTimeout(timer);
      resolve(el);
    };
    const obs = new MutationObserver(() => {
      const el = pick();
      if (el) finish(el);
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true });
    const timer = setTimeout(() => finish(null), timeoutMs);
  });
}

/** Where the card goes: under the spotlight if it fits there, over it if it fits there, and
    otherwise on the roomier side, overlapping the spotlight rather than leaving the screen. `size`
    is the card as measured: a guessed height once put the Next button below a phone's edge. */
export function placeCard(
  spot: { top: number; left: number; width: number; height: number } | null,
  size: { w: number; h: number },
  view: { w: number; h: number },
  gap: number,
): { top: number; left: number } {
  const maxTop = Math.max(gap, view.h - size.h - gap);
  const maxLeft = Math.max(gap, view.w - size.w - gap);
  if (!spot) {
    return { top: Math.min(maxTop, Math.max(gap, (view.h - size.h) / 2)), left: Math.min(maxLeft, Math.max(gap, (view.w - size.w) / 2)) };
  }
  const left = Math.max(gap, Math.min(maxLeft, spot.left + spot.width / 2 - size.w / 2));
  const under = spot.top + spot.height + gap;
  const over = spot.top - gap - size.h;
  if (under <= maxTop) return { top: Math.max(gap, under), left };
  if (over >= gap) return { top: Math.min(maxTop, over), left };
  const roomBelow = view.h - (spot.top + spot.height);
  return { top: roomBelow >= spot.top ? maxTop : gap, left };
}

/** An element's laid-out size (transforms ignored) and the window's, kept current. */
export function useSizes(ref: RefObject<HTMLElement | null>, guess: { w: number; h: number }) {
  const [sizes, setSizes] = useState({ card: guess, view: { w: 0, h: 0 } });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSizes({
      card: { w: el.offsetWidth, h: el.offsetHeight },
      view: { w: window.innerWidth, h: window.innerHeight },
    });
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    window.addEventListener("resize", read);
    return () => { watch.disconnect(); window.removeEventListener("resize", read); };
  }, [ref]);
  return sizes;
}

/** Track an element's getBoundingClientRect, updating on scroll/resize via rAF. */
export function useAnchorRect(el: HTMLElement | null): DOMRect | null {
  const [rect, setRect] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (!el) { setRect(null); return; }
    let raf = 0;
    const measure = () => setRect(el.getBoundingClientRect());
    measure();
    const onChange = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    window.addEventListener("scroll", onChange, true);
    window.addEventListener("resize", onChange);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onChange, true);
      window.removeEventListener("resize", onChange);
    };
  }, [el]);
  return rect;
}
