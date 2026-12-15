"use client";
/* The anatomy chart on the waiting-room wall: "The eye, from the side", drawn in code. Its six
 * labels are the region lens (caseFilter's REGIONS, the old atlas's keyword match); a leader
 * line joins each label to its part. Pressing a label lights that part in brand blue while the
 * others step back, and puts its one teaching line under the title; pressing it again is the
 * whole clinic. The labels are the buttons; the drawing and the lines are a picture of them.
 *
 * The lines are measured, not drawn by hand: each runs from its label's inner edge to an
 * anchor dot on its part, so they meet at every size a tier gives the chart. */
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { READOUT, REGIONS, type RegionId } from "@/aurora/lib/caseFilter";
import { cx } from "@/components/craft/cx.ts";

const SIDE: Record<RegionId, "left" | "right"> = {
  iris: "left", cornea: "left", lens: "left", retina: "right", macula: "right", optic: "right",
};

/** An arc of the globe (centre 95,75), clockwise from a0 to a1 degrees. */
function arc(r: number, a0: number, a1: number): string {
  const p = (a: number) => [95 + r * Math.cos((a * Math.PI) / 180), 75 + r * Math.sin((a * Math.PI) / 180)]
    .map((v) => v.toFixed(1)).join(" ");
  return `M${p(a0)}A${r} ${r} 0 0 1 ${p(a1)}`;
}

function Eye({ lit }: { lit: RegionId | null }) {
  const on = (id: RegionId) => (id === lit ? "on" : undefined);
  return (
    <svg className="wr-chart__eye" viewBox="13 14 170 124" aria-hidden="true">
      <path className={cx("wr-x wr-x--nerve", on("optic"))} data-part="optic" d="M149 84Q166 86 180 92V106Q164 101 148 99Z" />
      <circle className="wr-x wr-x--sclera" cx="95" cy="75" r="58" />
      <circle className="wr-x wr-x--vitreous" cx="95" cy="75" r="51" />
      <path className={cx("wr-x wr-x--retina", on("retina"))} data-part="retina" d={arc(51, -142, -42)} />
      <path className={cx("wr-x wr-x--retina", on("retina"))} data-part="retina" d={arc(51, 42, 142)} />
      <path className="wr-x wr-x--pole" d={arc(51, -42, 42)} />
      <path className={cx("wr-x wr-x--cornea", on("cornea"))} data-part="cornea" d="M45 46Q14 75 45 104Q36 75 45 46Z" />
      <path className="wr-x wr-x--ciliary" d="M47 41L58 47L52 52ZM47 109L58 103L52 98Z" />
      <path className={cx("wr-x wr-x--iris", on("iris"))} data-part="iris" d="M50 49V66M50 84V101" />
      <ellipse className={cx("wr-x wr-x--lens", on("lens"))} data-part="lens" cx="61" cy="75" rx="8" ry="17" />
      <circle className={cx("wr-x wr-x--macula", on("macula"))} data-part="macula" cx="144" cy="75" r="4.5" />
      <ellipse className={cx("wr-x wr-x--disc", on("optic"))} data-part="optic" cx="143.5" cy="91" rx="3.6" ry="6.4" />
      {/* Where each leader line lands. */}
      <circle data-anchor="iris" cx="50" cy="56" r=".5" />
      <circle data-anchor="cornea" cx="30" cy="75" r=".5" />
      <circle data-anchor="lens" cx="61" cy="86" r=".5" />
      <circle data-anchor="retina" cx="110" cy="26" r=".5" />
      <circle data-anchor="macula" cx="144" cy="75" r=".5" />
      <circle data-anchor="optic" cx="146" cy="93" r=".5" />
    </svg>
  );
}

interface Lead { id: RegionId; d: string; x: number; y: number }

export function EyeChart({ lit, counts, onPress }: {
  lit: RegionId | null;
  counts: Record<RegionId, number>;
  onPress: (id: RegionId) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [leads, setLeads] = useState<Lead[]>([]);

  const measure = useCallback(() => {
    const el = body.current;
    if (!el) return;
    const b = el.getBoundingClientRect();
    const next: Lead[] = [];
    for (const btn of el.querySelectorAll<HTMLElement>(".wr-part")) {
      const id = btn.dataset.part as RegionId;
      const dot = el.querySelector(`[data-anchor="${id}"]`);
      if (!dot) continue;
      const r = btn.getBoundingClientRect();
      const a = dot.getBoundingClientRect();
      const left = SIDE[id] === "left";
      const x1 = +((left ? r.right : r.left) - b.left).toFixed(1);
      const y1 = +(r.top + r.height / 2 - b.top).toFixed(1);
      const x = +(a.left + a.width / 2 - b.left).toFixed(1);
      const y = +(a.top + a.height / 2 - b.top).toFixed(1);
      next.push({ id, d: `M${x1} ${y1}H${+(x1 + (left ? 8 : -8)).toFixed(1)}L${x} ${y}`, x, y });
    }
    setBox({ w: +b.width.toFixed(1), h: +b.height.toFixed(1) });
    setLeads(next);
  }, []);

  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of el.querySelectorAll(".wr-part, .wr-chart__eye")) ro.observe(child);
    let live = true;
    document.fonts?.ready.then(() => { if (live) measure(); });
    return () => { live = false; ro.disconnect(); };
  }, [measure]);

  const litLabel = lit ? REGIONS.find((r) => r.id === lit)?.label : null;

  return (
    <section className="wr-chart" aria-labelledby="wr-chart-t" data-lit={lit ?? undefined} data-testid="eye-chart">
      <header className="wr-chart__head">
        <h2 id="wr-chart-t">The eye, from the side</h2>
        <p aria-live="polite" data-testid="chart-readout">
          {lit ? <><b>{litLabel}.</b> {READOUT[lit]}</> : "Press a part to see who is waiting with it. Press it again for the whole clinic."}
        </p>
      </header>
      <div className="wr-chart__body" ref={body}>
        <Eye lit={lit} />
        <svg className="wr-chart__leads" viewBox={`0 0 ${box.w || 1} ${box.h || 1}`} aria-hidden="true" data-testid="chart-leads">
          {leads.map((l) => (
            <g key={l.id} data-lead={l.id} className={l.id === lit ? "on" : undefined}>
              <path d={l.d} />
              <circle cx={l.x} cy={l.y} r="3.2" />
            </g>
          ))}
        </svg>
        {REGIONS.map((r) => (
          <button
            key={r.id}
            type="button"
            className="wr-part"
            data-part={r.id}
            data-side={SIDE[r.id]}
            aria-pressed={lit === r.id}
            onClick={() => onPress(r.id)}
          >
            {/* Word by word: on a phone "Peripheral retina" stacks into two lines on purpose
                (the chart's label boxes are narrow there), and a word is never split. The
                spaces are real text, so the button's name is its words: "Lens 1 patient". */}
            <span className="wr-part__name">
              {r.label.split(" ").map((w, i) => <span key={i}>{i ? " " : null}{w}</span>)}
            </span>{" "}
            <b>{counts[r.id]}<span className="gm-sr"> {counts[r.id] === 1 ? "patient" : "patients"}</span></b>
          </button>
        ))}
      </div>
    </section>
  );
}
