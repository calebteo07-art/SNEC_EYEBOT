"use client";
/* The rows of seats: one row per tier, then the seen, each opening with a post sign (the
 * series, the tier, its line, its count). Each patient is the consult room's own drawn
 * Patient, shoulders up, holding a paper ticket. A row slides sideways; on a laptop a ">" key
 * appears while there is more of it to see.
 *
 * A seat is one button over the drawing (the drawing is a picture of the words the button
 * says): pressing it picks that patient. A locked seat stays focusable, so its hint can be
 * read, but it is aria-disabled and can never be picked. */
import { useCallback, useEffect, useRef, useState } from "react";
import { Patient } from "@/components/patients/Patient.tsx";
import { emotionOf, lookOf } from "@/components/patients/consult.ts";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk } from "@/components/game/motion.ts";
import { seatLabel, seatState, type HallRow, type WaitingCase } from "./queue.ts";
import { Glyph } from "./glyphs.tsx";

export const procedureOf = (c: WaitingCase) => c.set_label || c.topic;

function Seat({ c, num, tier, picked, called, onPick }: {
  c: WaitingCase;
  num: number | undefined;
  tier: string;
  picked: boolean;
  called: boolean;
  onPick: (c: WaitingCase) => void;
}) {
  const state = seatState(c);
  const p = c.patient;
  const look = lookOf(p.face, p.name);
  const emotion = state === "seen" ? "relieved" : emotionOf(p.presenting_complaint);
  return (
    <li
      className="wr-seat"
      data-state={state}
      data-picked={picked || undefined}
      data-called={called || undefined}
      data-testid="seat"
      data-case={c.case_id}
      data-num={num}
    >
      <div className="wr-pick" aria-hidden="true">
        <span className="wr-chair"><i /></span>
        <div className="wr-who">
          <Patient
            look={look}
            state={{ pose: picked ? "listening" : "idle", emotion, mouth: "rest", nod: false }}
            name={p.name}
            chair={false}
            decorative
          />
          {state === "locked" ? <span className="wr-zz"><i>z</i><i>z</i></span> : null}
        </div>
        <span className="wr-ticket" data-tier={tier}>
          <span className="wr-ticket__num">
            <span>{num}</span>
            {state === "locked" ? (
              <span className="wr-ticket__lock"><Glyph name="lock" />Not yet</span>
            ) : state === "seen" ? (
              <span className="wr-ticket__seen"><Glyph name="tick" />Seen</span>
            ) : (
              <span className="wr-ticket__min">~{c.estimated_minutes} min</span>
            )}
          </span>
          {/* One clamp over both: a long name takes a second line from the complaint. */}
          <span className="wr-ticket__words">
            <span className="wr-ticket__name">{p.name}<small> · {p.age}</small></span>
            {state === "locked"
              ? <span className="wr-ticket__hint">{c.unlock_hint || "Clear an earlier patient to unlock."}</span>
              : <span className="wr-ticket__cc">{p.presenting_complaint}</span>}
          </span>
          {state === "locked" ? null : <span className="wr-ticket__clinic">{procedureOf(c)}</span>}
          {state === "seen" ? <span className="wr-stamp">Seen</span> : null}
        </span>
      </div>
      <button
        type="button"
        className="wr-seat__key"
        aria-pressed={picked}
        aria-disabled={state === "locked" || undefined}
        data-testid="seat-key"
        onClick={() => { if (state !== "locked") onPick(c); }}
      >
        <span className="gm-sr">{seatLabel(c, num, procedureOf(c))}</span>
      </button>
    </li>
  );
}

function Row({ row, numbers, picked, called, onPick }: {
  row: HallRow<WaitingCase>;
  numbers: Map<string, number>;
  picked: string | null;
  called: string | null;
  onPick: (c: WaitingCase) => void;
}) {
  const bench = useRef<HTMLUListElement>(null);
  const [more, setMore] = useState(false);
  const measure = useCallback(() => {
    const el = bench.current;
    if (el) setMore(el.scrollWidth - el.clientWidth - el.scrollLeft > 8);
  }, []);
  useEffect(() => {
    const el = bench.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure, row.items.length]);
  const titleId = `wr-row-${row.kind}`;
  return (
    <section className="wr-row" data-tier={row.kind} aria-labelledby={titleId} data-testid="row">
      <header className="wr-post">
        <div className="wr-post__plate">
          <span className="wr-post__series">{row.series}</span>
          <h2 id={titleId}>{row.label}</h2>
          {row.hint ? <span className="wr-post__hint">{row.hint}</span> : null}
          <span className="wr-post__n" data-testid="row-count">{row.count}</span>
        </div>
        <i className="wr-post__pole" aria-hidden="true" />
      </header>
      <div className="wr-bench-wrap">
        <ul className="wr-bench" ref={bench} onScroll={measure}>
          {row.items.map((c) => (
            <Seat
              key={c.case_id}
              c={c}
              num={numbers.get(c.case_id)}
              tier={row.kind}
              picked={picked === c.case_id}
              called={called === c.case_id}
              onPick={onPick}
            />
          ))}
        </ul>
        {more ? (
          <GameKey
            className="wr-more"
            aria-label={`More patients in ${row.label}`}
            onClick={() => bench.current?.scrollBy({ left: bench.current.clientWidth * 0.8, behavior: motionOk() ? "smooth" : "auto" })}
          >
            <Glyph name="next" />
          </GameKey>
        ) : null}
      </div>
    </section>
  );
}

export function Hall({ rows, numbers, picked, called, onPick }: {
  rows: readonly HallRow<WaitingCase>[];
  numbers: Map<string, number>;
  picked: string | null;
  called: string | null;
  onPick: (c: WaitingCase) => void;
}) {
  return (
    <>
      {rows.map((r) => (
        <Row key={r.kind} row={r} numbers={numbers} picked={picked} called={called} onPick={onPick} />
      ))}
    </>
  );
}
