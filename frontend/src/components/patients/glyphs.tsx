/* The consult's glyphs: drawn in the toy weight (a heavy round stroke), in the key's own
 * colour. Decorative every time: the key they sit on carries the words. */
import type { ReactNode } from "react";

export type GlyphName = "mic" | "mic-off" | "keys" | "back" | "chart" | "clock" | "hand" | "end" | "tick" | "lock" | "miss" | "send" | "talk" | "ring";

const PATHS: Record<GlyphName, ReactNode> = {
  mic: (
    <>
      <rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill="currentColor" />
      <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3" />
    </>
  ),
  "mic-off": (
    <>
      <rect x="8.5" y="2.5" width="7" height="12" rx="3.5" />
      <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3M4 3l16 18" />
    </>
  ),
  keys: (
    <>
      <rect x="2.5" y="5.5" width="19" height="13" rx="3" />
      <path d="M6.5 9.5h.01M10.2 9.5h.01M13.8 9.5h.01M17.5 9.5h.01M8 14.5h8" />
    </>
  ),
  back: <path d="M14.5 5l-7 7 7 7" />,
  chart: (
    <>
      <rect x="4.5" y="4" width="15" height="17.5" rx="2.5" />
      <path d="M9 4V2.5h6V4M8.5 10l1.5 1.5 3-3M8.5 16.5h7" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4.5l3 1.5M9.5 2.5h5" />
    </>
  ),
  hand: <path d="M8 12V5.2a1.6 1.6 0 0 1 3.2 0V11V3.8a1.6 1.6 0 0 1 3.2 0V11V5.4a1.6 1.6 0 0 1 3.2 0V15c0 3.6-2.6 6.5-6.2 6.5-2.6 0-4-1-5.4-3.2L3.6 14.6a1.6 1.6 0 0 1 2.6-1.8L8 14.6" />,
  end: <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />,
  tick: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="10" rx="2.5" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  miss: <path d="M12 5v9M12 18.5h.01" />,
  send: <path d="M4 12h15M13 6l6 6-6 6" />,
  ring: <circle cx="12" cy="12" r="7.5" />,
  talk: <path d="M4.5 5.5h15a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H12l-4.5 4v-4h-3A1.5 1.5 0 0 1 3 15V7a1.5 1.5 0 0 1 1.5-1.5z" />,
};

export function Glyph({ name }: { name: GlyphName }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
