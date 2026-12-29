"use client";
/* The first-login tour, "Bring it into focus" (docs/design-locks.md): four stops in the big window
 * of Iris's lens machine, each one something the student does.
 *
 * A native modal <dialog>, so focus stays inside and the page behind is inert. Each stop is
 * announced with its number, its name and Iris's line, and focus moves to its first key. Esc
 * skips. All motion is CSS, and with reduced motion the screen simply changes.
 *
 * A chunk of its own (TourProvider imports it when a tour starts), drawn over whatever route is
 * open, so it brings the rules it draws with: its own, and the patients' for the two of them in it. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CheckGlyph, CrossGlyph } from "@/components/craft/glyphs.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { lookOf } from "@/components/patients/consult.ts";
import { Patient } from "@/components/patients/Patient.tsx";
import { Glyph } from "@/components/waiting/glyphs.tsx";
import { backTo, CARD, LINES, PICKS, stopCount, stopWords, TURNS, type TurnId } from "./lines.ts";
import { BIG_RING, BODY, CHART, CorkBoard, LENS_AT, OCCLUDER, PADDLE, RAYS, SMALL_RING } from "./Machine.tsx";
import "@/styles/patients.css";
import "@/styles/tour.css";
import { act, canGo, FIRST, forward, goTo, STOPS, type At, type Go } from "./tour.ts";

const PLAY = <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5v15l12.5-7.5z" /></svg>;
const ICONS: ReactNode[] = [
  ...["scope", "deck", "tutor"].map((n) => <img key={n} src={`/brand/home/icon-${n}.webp`} alt="" width={96} height={96} />),
  PLAY,
];
const FACE: Partial<Record<TurnId, string>> = { fatimah: "malay_female_middle", koh: "chinese_male_senior" };

/** The words Iris says at this moment. */
function lineAt(at: At, turn: TurnId): string {
  const done = at.did !== null;
  if (at.stop === 0) return done ? LINES.patients.done : LINES.patients.say;
  if (at.stop === 1) return !done ? LINES.flashcards.say : at.did === CARD.right ? LINES.flashcards.right : LINES.flashcards.wrong;
  if (at.stop === 2) return done ? LINES.tutor.done : LINES.tutor.say;
  return TURNS[turn].say;
}

function Scene({ at, turn, number }: { at: At; turn: TurnId; number?: number }) {
  const done = at.did !== null;
  if (at.stop === 0) {
    // Two still copies, one blurred. The sharp one fades in over it; the blur itself never moves.
    return (
      <div className="tr-sc tr-room" data-sharp={done || undefined}>
        <div className="tr-sc tr-blur">{CHART}</div>
        <div className="tr-sc tr-room tr-sharp">{CHART}{OCCLUDER}</div>
        <div className="tr-sc">{PADDLE}</div>
      </div>
    );
  }
  if (at.stop === 1) {
    return (
      <>
        <div className="tr-sc tr-velvet" />
        <div className="tr-card">
          <div className="tr-card__pic" />
          {done ? (
            <p className="tr-why" key="why">
              {at.did !== CARD.right ? <b data-tone="no"><CrossGlyph /><span className="gm-sr">{LINES.flashcards.yours}</span>{CARD.options[at.did ?? 0]}</b> : null}
              <b><CheckGlyph /><span className="gm-sr">{LINES.flashcards.answer}</span>{CARD.options[CARD.right]}</b>
              {CARD.why}
            </p>
          ) : <p>{CARD.stem}</p>}
        </div>
      </>
    );
  }
  if (at.stop === 2) {
    const pick = at.did === null ? null : PICKS[at.did];
    return (
      <div className="tr-sc tr-board">
        {RAYS}
        {pick ? (
          <>
            <p className="tr-me"><small>{LINES.tutor.you}</small>{pick.ask}</p>
            <p className="tr-her"><small>{LINES.tutor.iris}</small>{pick.back}</p>
          </>
        ) : <p className="tr-ask0">{LINES.tutor.board}</p>}
      </div>
    );
  }
  const t = TURNS[turn];
  if (t.sign) return <div className="tr-sc tr-cork"><CorkBoard sign={t.sign} /></div>;
  return (
    <div className="tr-sc tr-hall">
      <div className="tr-seat" /><div className="tr-seat" />
      {number ? <div className="tr-led"><span className="gm-sr">{LINES.ticket}</span>{number}</div> : null}
      <div className="tr-who">
        <Patient look={lookOf(FACE[turn], t.patient ?? "")} state={{ pose: "idle", emotion: "calm", mouth: "rest", nod: false }} name={t.name} chair={false} decorative />
      </div>
    </div>
  );
}

export function Tour({ turn, replay, number, onSkip, onGo }: {
  turn: TurnId;
  /** From the account sheet: nothing waits, so the pick opens at once. */
  replay: boolean;
  /** The patient's ticket in the waiting room, once the list has said. */
  number?: number;
  onSkip: () => void;
  onGo: (go: Go) => void;
}) {
  const [at, setAt] = useState<At>(FIRST);
  const [heard, setHeard] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const keys = useRef<HTMLDivElement>(null);
  const done = at.did !== null;
  const line = lineAt(at, turn);
  const mine = TURNS[turn];
  const last = at.stop === STOPS.length - 1;

  // An effect, like the password card: the account sheet closes first and hands focus back, so
  // closing the tour returns it to the same button.
  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
  }, []);
  useLayoutEffect(() => {
    const d = dialog.current;
    return () => d?.close();
  }, []);
  useEffect(() => {
    dialog.current?.scrollTo(0, 0);
    keys.current?.querySelector("button")?.focus({ preventScroll: true });
    setHeard(stopWords(at.stop, line));
  }, [at.stop, line]);

  const did = (n: number) => setAt((a) => act(a, n));
  const next = <GameKey tone="gold" size="lg" className="tr-huge" data-testid="tour-next" onClick={() => setAt(forward)}>{PLAY}{LINES.next}</GameKey>;
  // Shown only on a page zoomed until it scrolls, where the window is under the key.
  const below = <p className="tr-below" data-testid="tour-below" aria-hidden="true">{PLAY}{LINES.below}</p>;
  const stops: ReactNode[] = [
    <GameKey key="pinhole" tone="gold" size="lg" className="tr-huge" sound="correct" data-testid="tour-pinhole" onClick={() => did(0)}>{LINES.patients.key}</GameKey>,
    CARD.options.map((o, i) => (
      <GameKey key={o} className="tr-opt" sound={i === CARD.right ? "correct" : "miss"} data-testid={`tour-answer-${i}`} onClick={() => did(i)}><span data-ct-answer>{o}</span></GameKey>
    )),
    PICKS.map((p, i) => (
      <GameKey key={p.ask} className="tr-opt tr-ask" data-testid={`tour-ask-${i}`} onClick={() => did(i)}><span data-ct-answer>{p.ask}</span></GameKey>
    )),
    <>
      <GameKey tone="gold" size="lg" className="tr-huge" sound="correct" data-testid="tour-go" onClick={() => onGo(turn === "staff" ? "staff" : "patient")}>
        {turn === "staff" ? null : <Glyph name="bell" />}{mine.key}
      </GameKey>
      <GameKey tone="cream" size="lg" data-testid="tour-deck" onClick={() => onGo("deck")}>{replay ? LINES.deckReplay : LINES.deck}</GameKey>
      {replay ? null : <p className="tr-first" data-testid="tour-waits"><b>{mine.wait}</b> {LINES.first}</p>}
    </>,
  ];
  const room = done ? 1 : [1, CARD.options.length, PICKS.length, replay ? 2 : 3][at.stop];
  const stamp = !done || at.stop > 1 ? null : at.stop === 0 ? LINES.patients.stamp : at.did === CARD.right ? LINES.flashcards.stamp : LINES.flashcards.stampWrong;

  return (
    <dialog
      ref={dialog}
      className="tr gm-layer"
      data-testid="tour"
      data-stop={STOPS[at.stop]}
      data-done={done}
      data-n={room}
      aria-label={LINES.tour}
      onCancel={(e) => { e.preventDefault(); onSkip(); }}
      onClose={() => { if (!dialog.current?.open) onSkip(); }}
    >
      <p className="gm-sr" role="status" data-testid="tour-said">{heard}</p>
      <div className="tr-stage">
        {BODY}
        <div className="tr-win tr-big"><div className="tr-scene" key={at.stop}><Scene at={at} turn={turn} number={number} /></div></div>
        <div className="tr-dial" key={`dial-${at.stop}`} aria-hidden="true">{BIG_RING}</div>
        {ICONS.map((icon, i) => {
          const ticked = i < at.done;
          const lens = {
            className: "tr-lens",
            "data-s": i === at.stop ? "on" : ticked ? "ok" : "to",
            style: { "--lx": LENS_AT[i][0], "--ly": LENS_AT[i][1], "--i": i } as CSSProperties,
          };
          const face = <>{icon}{ticked ? <i aria-hidden="true"><CheckGlyph /></i> : null}</>;
          return canGo(at, i)
            ? <button key={i} type="button" {...lens} aria-label={backTo(i)} data-testid={`tour-lens-${i}`} onClick={() => setAt((a) => goTo(a, i))}>{face}</button>
            : <span key={i} {...lens} aria-hidden="true">{face}</span>;
        })}
        <div className="tr-shelf" />
        <div className="tr-win tr-small"><img className="tr-iris" data-beat={done ? 1 : 0} src="/brand/iris.png" alt="" width={1024} height={1024} /></div>
        {SMALL_RING}
        {last ? <div className="tr-tick"><b>{mine.name}</b>{mine.about}</div> : null}
        {stamp ? <div className="tr-stamp" key={stamp} data-tone={stamp === LINES.flashcards.stampWrong ? "miss" : undefined} aria-hidden="true">{stamp}</div> : null}
        <p className="tr-talk" key={line} data-testid="tour-says"><span>{line}</span></p>
        <div className="tr-place" key={`place-${at.stop}`}><div className="tr-plate"><h2>{LINES.names[at.stop]}</h2><small>{stopCount(at.stop)}</small></div></div>
        <div className="tr-keys" key={`keys-${at.stop}-${done}`} ref={keys} data-n={room}>{done ? <>{next}{below}</> : stops[at.stop]}</div>
        <GameKey tone="cream" className="tr-skip" data-testid="tour-skip" onClick={onSkip}>{LINES.skip}</GameKey>
      </div>
    </dialog>
  );
}
