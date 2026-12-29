"use client";
/* The anatomy chart on the waiting-room wall: the old atlas plate, "the Living Eye" (a sagittal
 * section fused with a fundus view), with its six pins where they were calibrated to the
 * picture. Its labels are the region lens (caseFilter's REGIONS, the old atlas's keyword
 * match) and sit beside the plate, a leader line from each to its pin. Pressing a label lights
 * its pin in brand blue while the others step back, and puts its one teaching line under the
 * title; pressing it again is the whole clinic. The labels are the buttons; the plate, its
 * pins and the lines are a picture of them.
 *
 * The lines are measured, not drawn by hand: each runs from its label's inner edge to its pin,
 * so they meet at every size a tier gives the chart.
 *
 * On a phone the chart arrives folded to one key, so the first patient is on screen. The key
 * says what the chart is for ("Pick by eye part"; "eye chart" is what you read letters off in a
 * clinic) and, once a part is lit, who is showing ("Cornea only"). waiting.css decides where it
 * folds, so the server's first paint is already right. */
import { useCallback, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { READOUT, REGIONS, type RegionId } from "@/aurora/lib/caseFilter";
import { Glyph } from "./glyphs.tsx";

const SIDE: Record<RegionId, "left" | "right"> = {
  iris: "left", cornea: "left", lens: "left", retina: "right", macula: "right", optic: "right",
};
/* Top to bottom on each side, so no two leader lines cross: the order they are drawn in is the
   order they are read and tabbed in. */
const ORDER: RegionId[] = ["iris", "cornea", "lens", "optic", "macula", "retina"];

/* The plate and its pins, unchanged from the old atlas (eye-atlas-plate-00, 1200x896; the
   PNG beside the WebP is the master): the anterior pole on the left (cornea, iris, lens), the posterior on the right (optic disc,
   macula), the peripheral retina on the lower wall. Percentages of the plate. */
const PLATE = "/media/accents/eye-atlas-plate-00.webp";
const PIN: Record<RegionId, { x: number; y: number }> = {
  cornea: { x: 12, y: 48 }, iris: { x: 22, y: 51 }, lens: { x: 31, y: 51 },
  optic: { x: 63, y: 40 }, macula: { x: 61, y: 50 }, retina: { x: 48, y: 73 },
};

function Plate({ lit, counts }: { lit: RegionId | null; counts: Record<RegionId, number> }) {
  return (
    <div className="wr-chart__eye">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={PLATE} alt="Sagittal cross-section of the eye fused with an ophthalmoscopic fundus view" width={1200} height={896} decoding="async" />
      {ORDER.map((id) => (
        <span
          key={id}
          className="wr-pin"
          data-anchor={id}
          data-on={id === lit || undefined}
          data-empty={counts[id] === 0 || undefined}
          style={{ "--x": `${PIN[id].x}%`, "--y": `${PIN[id].y}%` } as CSSProperties}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

interface Lead { id: RegionId; d: string; x: number; y: number }

export function EyeChart({ lit, counts, onPress }: {
  lit: RegionId | null;
  counts: Record<RegionId, number>;
  onPress: (id: RegionId) => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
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
    // The plate's height is the picture's: measure again once it has decoded.
    const img = el.querySelector("img");
    img?.addEventListener("load", measure);
    let live = true;
    document.fonts?.ready.then(() => { if (live) measure(); });
    return () => { live = false; ro.disconnect(); img?.removeEventListener("load", measure); };
  }, [measure]);

  const litLabel = lit ? REGIONS.find((r) => r.id === lit)?.label : null;
  // The folded key's two lines are set here, never left to the browser: "Peripheral / retina only".
  const words = litLabel?.split(" ") ?? [];
  const last = words.length > 1 ? `${words.pop()} only` : "only";
  const key = litLabel ? [words.join(" "), last] : ["Pick by", "eye part"];

  return (
    <section className="wr-chart" aria-labelledby="wr-chart-t" data-lit={lit ?? undefined} data-open={open || undefined} data-testid="eye-chart">
      <button type="button" className="wr-chart__fold" aria-expanded={open} aria-controls="wr-chart-b" data-testid="chart-fold" onClick={() => setOpen((o) => !o)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PLATE} alt="" width={1200} height={896} decoding="async" />
        <span className="wr-chart__key"><span>{key[0]}</span> <span>{key[1]}</span></span>
        <Glyph name="next" />
      </button>
      <header className="wr-chart__head">
        <h2 id="wr-chart-t">The eye, from the side</h2>
        <p aria-live="polite" data-testid="chart-readout">
          {lit ? <><b>{litLabel}.</b> {READOUT[lit]}</> : "Press a part to see who is waiting with it. Press it again for the whole clinic."}
        </p>
      </header>
      <div className="wr-chart__body" id="wr-chart-b" ref={body}>
        <Plate lit={lit} counts={counts} />
        <svg className="wr-chart__leads" viewBox={`0 0 ${box.w || 1} ${box.h || 1}`} aria-hidden="true" data-testid="chart-leads">
          {leads.map((l) => (
            <g key={l.id} data-lead={l.id} className={l.id === lit ? "on" : undefined}>
              <path d={l.d} />
              <circle cx={l.x} cy={l.y} r="3.2" />
            </g>
          ))}
        </svg>
        {ORDER.map((id) => REGIONS.find((r) => r.id === id)!).map((r) => (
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
