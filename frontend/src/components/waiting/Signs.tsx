"use client";
/* The clinic signs hanging from the rod across the ceiling: "Whole clinic", then one sign per
 * clinic (the topic sets of the pool), each with its count. One lens at a time across the
 * signs and the eye chart (caseFilter's toggleTopic): the lit sign is the one in use, and
 * lighting one swings it once on its chains. */
import { useState } from "react";
import type { Sign } from "./queue.ts";
import { Glyph } from "./glyphs.tsx";

const n = (count: number) => `${count} ${count === 1 ? "patient" : "patients"}`;

export function Signs({ signs, total, topic, whole, onWhole, onSign }: {
  signs: readonly Sign[];
  total: number;
  /** The lit clinic, if a clinic is the lens. */
  topic: string | null;
  /** Nothing is lit: the whole clinic is on show. */
  whole: boolean;
  onWhole: () => void;
  onSign: (key: string) => void;
}) {
  // Only a press swings a sign, never the first paint.
  const [swung, setSwung] = useState<string | null>(null);
  return (
    <div className="wr-signs" role="group" aria-label="Show patients by clinic" data-testid="signs">
      <div className="wr-signs__track">
        <button
          type="button"
          className="wr-sign wr-sign--all"
          aria-pressed={whole}
          aria-label={`Whole clinic, ${n(total)}`}
          data-swing={swung === "" && whole ? "true" : undefined}
          data-testid="sign-all"
          onClick={() => { setSwung(""); onWhole(); }}
        >
          <span className="wr-sign__plate">Whole clinic <b>{total}</b></span>
        </button>
        {signs.length ? <span className="wr-signs__group" aria-hidden="true">Clinic</span> : null}
        {signs.map((s) => (
          <button
            key={s.key}
            type="button"
            className="wr-sign"
            aria-pressed={topic === s.key}
            aria-label={`${s.label}, ${n(s.count)}${s.done ? ", all seen" : ""}`}
            data-done={s.done || undefined}
            data-swing={swung === s.key && topic === s.key ? "true" : undefined}
            data-testid="sign"
            data-key={s.key}
            onClick={() => { setSwung(s.key); onSign(s.key); }}
          >
            <span className="wr-sign__plate">{s.done ? <Glyph name="tick" /> : null}{s.label} <b>{s.count}</b></span>
          </button>
        ))}
      </div>
    </div>
  );
}
