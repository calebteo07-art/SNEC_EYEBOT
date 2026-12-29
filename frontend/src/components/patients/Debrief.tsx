"use client";
/* The debrief: the server's grade, shown the way a game shows a result (docs/design-locks.md,
 * "Patients, the voice consult"). Every number here is the server's: the /100, the three
 * buckets and their maths, the safety line, the Lumens. Nothing is recomputed, so a spoken
 * consult's debrief can never disagree with the typed station's for the same grade. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { debriefTitle, passLine, safetyRead } from "@/aurora/lib/safetyRead";
import { scoreBuckets, type BucketSource } from "@/aurora/lib/scoreBuckets";
import { flyLumens } from "@/components/game/flight.ts";
import { GameKey } from "@/components/game/GameKey.tsx";
import { useCountTo } from "@/components/game/useCountTo.ts";
import { cue } from "@/lib/feedback.ts";
import { Glyph } from "./glyphs.tsx";

const PASS = 60;
const TONE: Record<string, string> = {
  "Exam-ready": "great", "Solid": "good", "Developing": "ok", "Keep practising": "low", "Not yet safe": "low",
};

export interface DebriefProps {
  result: BucketSource & { score_100: number; verdict: string; safe: boolean | null; missed_critical: string[] };
  coaching: { highlights: string[]; did_wrong: string[]; missed: string[]; focus: string } | null;
  /** Safe to name now the consult is over; it stayed hidden throughout. */
  topic: string;
  lumens: number;
  /** False when Lumens were due and could not be stored, so `lumens` is 0. */
  lumensSaved: boolean;
  saved: boolean;
  onSave: () => void;
  /** The cards that teach this station, or null when no deck does. */
  deck: { key: string; label: string } | null;
  /** The same patient from the start: a new attempt. */
  onAgain: () => void;
  onMore: () => void;
  onHome: () => void;
}

function List({ tone, glyph, title, items }: { tone: string; glyph: "tick" | "miss" | "ring"; title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="pt-coach" data-tone={tone}>
      <h3><Glyph name={glyph} />{title}</h3>
      <ul>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}

export function Debrief(p: DebriefProps) {
  const score = Math.round(p.result.score_100);
  // The count starts at nought and runs up to the grade; under reduced motion it is simply there.
  const [target, setTarget] = useState(0);
  useEffect(() => { setTarget(score); }, [score]);
  const shown = useCountTo(target, { delay: 250, duration: 1100 });

  // Lumens the server awarded leave this chip for the HUD, once.
  const coin = useRef<HTMLSpanElement>(null);
  const flown = useRef(false);
  useEffect(() => {
    if (flown.current || p.lumens <= 0 || !coin.current) return;
    flown.current = true;
    const r = coin.current.getBoundingClientRect();
    flyLumens({ x: r.left + r.width / 2, y: r.top + r.height / 2, amount: p.lumens });
    cue("reward");
  }, [p.lumens]);

  const passed = score >= PASS && p.result.safe !== false;
  const safety = safetyRead(p.result.safe, p.result.missed_critical);
  const buckets = scoreBuckets(p.result);
  const c = p.coaching;

  return (
    <div className="pt-doc" data-testid="debrief">
      <section className="gm-panel pt-card pt-card--wide" data-tone={TONE[p.result.verdict] ?? "ok"} aria-labelledby="pt-debrief-title">
        <h1 className={`gm-ribbon ${passed ? "gm-ribbon--gold " : ""}pt-card__ribbon`} id="pt-debrief-title" data-testid="debrief-title">
          {debriefTitle(score, PASS, p.result.safe)}
        </h1>

        <div className="pt-score">
          <p className="pt-score__num">
            <span className="gm-sr">Score: {score} out of 100. </span>
            <span aria-hidden="true" data-testid="score">{shown}</span>
            <small aria-hidden="true">/100</small>
          </p>
          <div className="pt-score__read">
            <p className="pt-score__verdict" data-testid="verdict">{p.result.verdict}</p>
            {p.topic ? <p className="pt-score__topic">{p.topic.replace(/_/g, " ")}</p> : null}
            {p.lumens > 0 ? (
              <span className="gm-coin" ref={coin} data-testid="debrief-lumens">
                <img src="/brand/home/lumen-coin.webp" alt="" width={24} height={24} />
                +{p.lumens}
                <span className="gm-sr"> Lumens</span>
              </span>
            ) : (
              <p className="pt-score__none" data-testid="debrief-lumens">
                {p.lumensSaved
                  ? "No new Lumens: a case pays for a better score than your best, and once passed it is practice."
                  : "Your Lumens did not save just now. We will try once more, so check your balance on Home."}
              </p>
            )}
          </div>
        </div>

        <div className="pt-pass">
          <span className={`gm-bar gm-bar--light ${passed ? "gm-bar--green" : "gm-bar--gold"}`} aria-hidden="true" style={{ "--gm-fill": Math.min(1, score / 100) } as CSSProperties}>
            <span className="gm-bar__fill" />
          </span>
          <i className="pt-pass__line" aria-hidden="true" />
          <p>Pass line {PASS}. {passLine(score, PASS, p.result.safe)}</p>
        </div>

        <p className="pt-safety" data-tone={safety.tone} data-testid="safety">
          <Glyph name={safety.tone === "ok" ? "tick" : safety.tone === "bad" ? "miss" : "ring"} />
          <span>{safety.line}</span>
        </p>

        <div className="pt-buckets">
          {buckets.map((b) => (
            <div className="pt-bucket" key={b.label}>
              <p className="pt-bucket__top"><span>{b.label}</span><b>{b.pts}<small>/{b.max}</small></b></p>
              <span className="gm-bar gm-bar--light" aria-hidden="true" style={{ "--gm-fill": b.max ? Math.min(1, b.pts / b.max) : 0 } as CSSProperties}>
                <span className="gm-bar__fill" />
              </span>
              {b.sub ? <p className="pt-bucket__sub">{b.sub}</p> : null}
              {b.parts && b.parts.length > 0 ? (
                <p className="pt-bucket__maths" data-testid="score-maths">
                  {b.parts.map((part) => `${part.label} ${part.pts}/${part.max}`).join(" · ")}
                </p>
              ) : null}
              {b.capReason ? <p className="pt-bucket__cap">{b.capReason}</p> : null}
              {(b.notes ?? []).map((n, i) => <p className="pt-bucket__why" key={i}>{n}</p>)}
            </div>
          ))}
        </div>

        {c ? (
          <div className="pt-coaches" data-testid="ai-summary">
            <List tone="good" glyph="tick" title="What you did well" items={c.highlights} />
            <List tone="watch" glyph="miss" title="Done wrong or only partly" items={c.did_wrong} />
            <List tone="miss" glyph="ring" title="Missed or lacking" items={c.missed} />
          </div>
        ) : null}
        {c?.focus ? <p className="pt-focus"><b>One thing for next time:</b> {c.focus}</p> : null}

        {!passed && p.deck ? (
          <div className="pt-save">
            <GameKey data-testid="debrief-cards" href={`/flashcards?topic=${p.deck.key}`}>Practise the cards</GameKey>
            <p>{p.deck.label}: what this patient was testing.</p>
          </div>
        ) : null}

        <div className="pt-save">
          <GameKey data-testid="save-session" disabled={p.saved} onClick={p.onSave}>
            <Glyph name={p.saved ? "tick" : "chart"} />
            {p.saved ? "Downloaded" : "Download report"}
          </GameKey>
          <p>
            {p.saved
              ? "Open the file, or print it to PDF to keep."
              : "Your score, the three lists above, the checklist and everything that was said. One download."}
          </p>
        </div>

        <div className="pt-card__keys" data-keys={passed ? 2 : 3}>
          <GameKey tone="cream" data-testid="debrief-home" onClick={p.onHome}>Home</GameKey>
          {/* After a fail the way on is the same patient; the gold key says so. */}
          <GameKey tone={passed ? "gold" : "blue"} size={passed ? "lg" : "md"} data-testid="debrief-more" onClick={p.onMore}>More patients</GameKey>
          {passed ? null : <GameKey tone="gold" size="lg" data-testid="debrief-again" onClick={p.onAgain}>Same patient again</GameKey>}
        </div>
      </section>
    </div>
  );
}
