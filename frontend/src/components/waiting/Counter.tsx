"use client";
/* The call counter along the bottom: Iris at the desk, the picked ticket, how you will see the
 * patient (Type or Talk, a two-way switch with one line under it), and CALL IN, the one gold
 * key. CALL IN is the toy key's markup on a plain button rather than GameKey, because GameKey
 * always plays the tap: a call plays the chime instead. */
import { tierLabel } from "@/aurora/lib/tiers";
import { MODE_LINE, tierDigit, type ConsultMode, type WaitingCase } from "./queue.ts";
import { procedureOf } from "./Hall.tsx";
import { Glyph } from "./glyphs.tsx";

const TIER_KIND = ["", "found", "dev", "adv", "more"];

export function Counter({ c, num, mode, calling, onMode, onCall }: {
  c: WaitingCase | undefined;
  num: number | undefined;
  mode: ConsultMode;
  calling: boolean;
  onMode: (m: ConsultMode) => void;
  onCall: () => void;
}) {
  const kind = !c ? "more" : c.completed && !c.locked ? "seen" : TIER_KIND[tierDigit(c.difficulty)];
  return (
    <div className="wr-counter" data-testid="counter">
      <div className="wr-iris">
        <img src="/brand/poses/wave.webp" alt="" width={300} height={300} />
        {calling && c ? (
          <p className="wr-bubble" data-testid="call-bubble"><b>{num}</b>, {c.patient.name}, please!</p>
        ) : null}
      </div>
      <div className="wr-call" id="wr-call" data-testid="counter-ticket">
        {c ? (
          <>
            <span className="wr-call__num" data-tier={kind}>{num}</span>
            <span className="wr-call__who">
              <b>{c.patient.name}, {c.patient.age}</b>
              <span>“{c.patient.presenting_complaint}”</span>
              <small>{procedureOf(c)} · {tierLabel(c.difficulty)} · ~{c.estimated_minutes} min</small>
            </span>
          </>
        ) : (
          <span className="wr-call__who"><b>Nobody to call yet</b></span>
        )}
      </div>
      <div className="wr-mode" role="group" aria-label="How you see this patient" data-testid="consult-mode">
        <div className="gm-seg">
          <button type="button" aria-pressed={mode === "type"} data-testid="mode-type" onClick={() => onMode("type")}>
            <Glyph name="keys" /><span className="wr-mode__word">Type</span>
          </button>
          <button type="button" aria-pressed={mode === "talk"} data-testid="mode-talk" onClick={() => onMode("talk")}>
            <Glyph name="mic" /><span className="wr-mode__word">Talk</span>
          </button>
        </div>
        <p>{MODE_LINE[mode]}</p>
      </div>
      <button
        type="button"
        className="gm-key gm-key--gold gm-key--lg gm-key--pulse wr-callkey"
        disabled={!c || calling}
        aria-describedby="wr-call"
        data-testid="call-in"
        onClick={onCall}
      >
        <span className="gm-key__face"><span className="gm-key__label"><Glyph name="bell" />Call in</span></span>
      </button>
    </div>
  );
}
