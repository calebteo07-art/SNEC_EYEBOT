"use client";
/* The desk the guest works from: six things, always the same six in the same places, so the
   next patient needs no learning. Drawn with the clinic's own classes (clinic.css). */
import type { ReactNode } from "react";
import { DESK, TOOLS, type Tool, type Visit } from "./visits.ts";

/* A disc of dots with no numeral in it, like the one the room holds up. */
const DOTS = Array.from({ length: 30 }, (_, i) => {
  const a = i * 2.39996, d = 6.4 * Math.sqrt(i + 0.6);
  return [45 + Math.cos(a) * d, 56 + Math.sin(a) * d, 3 + ((i * 7) % 5) * 0.5, i % 3] as const;
});

const ART: Record<Tool, ReactNode> = {
  record: (
    <svg viewBox="0 0 100 110">
      <rect className="cl-steel" x="10" y="14" width="80" height="92" rx="9" />
      <rect className="cl-white" x="19" y="26" width="62" height="72" rx="4" />
      <rect className="cl-dark" x="34" y="6" width="32" height="18" rx="6" />
      <circle className="cl-label" cx="34" cy="45" r="8" />
      <path className="visit-ink" d="M50 41h22M50 50h16M28 66h44M28 77h36M28 88h40" />
    </svg>
  ),
  talk: (
    <svg viewBox="0 0 110 110">
      <path className="cl-white" d="M18 14h74a12 12 0 0 1 12 12v42a12 12 0 0 1-12 12H52L30 100V80H18A12 12 0 0 1 6 68V26a12 12 0 0 1 12-12z" />
      <path className="visit-ink" d="M26 38h58M26 54h38" />
    </svg>
  ),
  rub: (
    <svg viewBox="0 0 90 110">
      <rect className="cl-white" x="16" y="36" width="58" height="68" rx="13" />
      <rect className="cl-label" x="16" y="60" width="58" height="24" />
      <path className="cl-steel" d="M39 36V22H18V9h38v27z" />
    </svg>
  ),
  plates: (
    <svg viewBox="0 0 90 110">
      <rect className="cl-white" x="3" y="10" width="84" height="92" rx="10" />
      {DOTS.map(([x, y, r, c], i) => <circle key={i} className={`cl-d${c}`} cx={x} cy={y} r={r} />)}
    </svg>
  ),
  machine: (
    <svg viewBox="0 0 120 110">
      <path className="cl-steel" d="M48 62h24v32H48z" />
      <rect className="cl-steel" x="18" y="90" width="84" height="15" rx="6" />
      <path className="cl-steel" d="M88 30h15v18H88z" />
      <rect className="cl-white" x="18" y="10" width="72" height="56" rx="13" />
      <rect className="cl-dark" x="31" y="22" width="36" height="28" rx="6" />
      <path className="visit-ink visit-ink--lit" d="M39 36h20" />
    </svg>
  ),
  drops: (
    <svg viewBox="0 0 90 110">
      <rect className="cl-white" x="22" y="30" width="46" height="74" rx="12" />
      <rect className="cl-label" x="22" y="56" width="46" height="26" />
      <path className="cl-steel" d="M33 30l5-22h14l5 22z" />
    </svg>
  ),
};

export function Desk({ visit, at, hint, miss, onPick }: {
  visit: Visit;
  at: number;
  /** The guest is stuck: lift the right thing off the desk. */
  hint: boolean;
  /** The last wrong pick, so it can shake its head. `n` replays it for the same thing. */
  miss: { tool: Tool; n: number } | null;
  onPick: (tool: Tool) => void;
}) {
  return (
    <div className="visit-desk" role="group" aria-label="On the desk">
      {DESK.map((tool) => {
        const done = visit.steps.slice(0, at).some((s) => s.tool === tool) && !visit.steps.slice(at).some((s) => s.tool === tool);
        const wrong = miss?.tool === tool;
        return (
          <button key={wrong ? `${tool}${miss.n}` : tool} type="button" className="visit-tool" data-tool={tool}
            data-hot={(hint && visit.steps[at]?.tool === tool) || undefined} data-miss={wrong || undefined}
            autoFocus={wrong} onClick={() => onPick(tool)}>
            <span className="visit-tool__art" aria-hidden="true">{ART[tool]}</span>
            {done ? <span className="visit-tick" role="img" aria-label="Done:" /> : null}
            <b>{TOOLS[tool].label}</b>
          </button>
        );
      })}
    </div>
  );
}
