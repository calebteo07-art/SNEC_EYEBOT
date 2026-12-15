/* The waiting room's glyphs, in the toy weight (a heavy round stroke) and the colour of
 * whatever they sit on. Decorative every time: the words beside them carry the meaning. */
import type { ReactNode } from "react";

export type WrGlyph = "mic" | "keys" | "search" | "lock" | "tick" | "next" | "bell";

const PATHS: Record<WrGlyph, ReactNode> = {
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
    </>
  ),
  keys: (
    <>
      <rect x="2.5" y="6" width="19" height="12" rx="3" />
      <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7.5 14h9" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m20 20-4.6-4.6" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </>
  ),
  tick: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  next: <path d="M9 5l7 7-7 7" />,
  bell: (
    <>
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
};

const WEIGHT: Partial<Record<WrGlyph, number>> = { tick: 3.4, next: 3, search: 2.8, keys: 2.4 };

export function Glyph({ name }: { name: WrGlyph }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={WEIGHT[name] ?? 2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
