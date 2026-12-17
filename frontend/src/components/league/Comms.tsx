"use client";
/* 2 · Comms: Iris calls the race. The screen's one live region (role="status"), so a pass, a
 * loss or a threat is announced through it once and never from anywhere else. A live region
 * speaks what CHANGES, not what it mounts with, so it mounts with nothing to say (the "Reading
 * the grid…" a sighted student sees is hidden from it) and the call arrives as one change, when
 * it lands. Iris is exactly brand/iris.png, never redrawn. */
import type { ReactNode } from "react";
import type { CallChip, IrisSegment } from "./league.ts";
import { G } from "./parts.tsx";

/** Iris's line: bold runs, coloured up (a gain) or down (a loss). */
export function IrisLine({ line }: { line: IrisSegment[] }) {
  return (
    <>
      {line.map((s, i) => s.strong
        ? <b key={i} data-tone={s.tone}>{s.text}</b>
        : <span key={i}>{s.text}</span>)}
    </>
  );
}

/** The other calls since my last visit. Good news first; a swap past the line is neutral. */
export function Calls({ chips, where }: { chips: CallChip[]; where: "comms" | "card" }) {
  if (chips.length === 0) return null;
  const glyph = { up: G.up, down: G.down, swap: G.swap, more: null } as const;
  return (
    <ul className={`du-calls du-calls--${where}`} aria-label="Since you last looked">
      {chips.map((c, i) => (
        <li key={i} data-dir={c.dir}>{glyph[c.dir]}<span>{c.text}</span></li>
      ))}
    </ul>
  );
}

export function Comms({ children = null, threat = false, tag, calls, testid = "league-comms" }: {
  /** Iris's line, or null until the call lands. */
  children?: ReactNode; threat?: boolean; tag?: string; calls?: ReactNode; testid?: string;
}) {
  return (
    <div className="du-comms" role="status" data-testid={testid} data-threat={threat || undefined}>
      <span className="du-comms__tag" aria-hidden="true"><span>{tag ?? (threat ? "Alert" : "Comms")}</span></span>
      <span className="du-comms__iris" aria-hidden="true">
        <img src="/brand/iris.png" alt="" width={64} height={64} />
        {threat && <i className="du-comms__alert">{G.alert}</i>}
      </span>
      <p>{children === null
        ? <span aria-hidden="true">Reading the grid…</span>
        : <><span className="gm-sr">Iris: </span>{children}</>}</p>
      {calls}
    </div>
  );
}
