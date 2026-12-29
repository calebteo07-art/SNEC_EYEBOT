"use client";
/* The stage with the curtains closed: the marquee's dare, Tonight's deck with START, and the
 * poster wall. Pressing a poster makes it tonight's deck and fetches nothing; START is the
 * only thing here that begins a round. Posters never move on their own, so each one is its
 * own target (the coverflow's rules existed because its targets moved). */
import { useRef, type KeyboardEvent } from "react";
import type { FlashcardSetInfo } from "@/hooks/useFlashcards";
import { isLadderCleared, nextLevel, rungWord } from "@/aurora/lib/deckLadder";
import { GameKey } from "@/components/game/GameKey.tsx";
import { DoorSlip } from "@/components/lost/DoorCard.tsx";
import { NOTES } from "@/components/lost/lostModel.ts";
import { cue } from "@/lib/feedback.ts";
import { TONIGHT_WHY, reviewLine, topicArt, topicBlurb, type TonightWhy } from "./rules.ts";
import type { ForecastView } from "./forecast.ts";
import type { FlashTaunt } from "./taunts.ts";
import { Bulbs, Stars } from "./parts.tsx";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Deck 2 of 5 · Steady": the rung START will play. */
export function rungLine(set: FlashcardSetInfo | undefined, level: number | null): string {
  if (!set) return "";
  const lvl = level ?? nextLevel(set.decks_completed, set.deck_count);
  return `Deck ${lvl} of ${set.deck_count} · ${cap(rungWord(lvl))}`;
}

export interface DeckPickProps {
  sets: FlashcardSetInfo[] | undefined;
  topicsFailed: boolean;
  weak: Set<string>;
  /** Cards due for review today; undefined while it is not known. */
  due: number | undefined;
  choice: { key: string | null; why: TonightWhy };
  /** The rung to replay on a cleared topic. */
  level: number | null;
  onLevel: (level: number) => void;
  onPick: (key: string | null) => void;
  onStart: () => void;
  busy: boolean;
  /** Why START did not start: a failed load, or a deck with nothing in it. */
  note: string | null;
  taunt: FlashTaunt;
  /** My memory forecast, or null when there is none to show: the review mix is then the
   *  plain poster it always was. */
  forecast: ForecastView | null;
}

export function DeckPick(p: DeckPickProps) {
  const wall = useRef<HTMLUListElement>(null);
  const sets = p.sets ?? [];
  const set = sets.find((s) => s.topic_key === p.choice.key);
  const cleared = !!set && isLadderCleared(set.decks_completed, set.deck_count);
  const name = set ? set.label : "Review mix";
  const keys: (string | null)[] = [null, ...sets.map((s) => s.topic_key)];
  const fc = p.forecast;

  // One tab stop for the wall; the arrows walk it and pick as they go, like any radio group.
  const walk = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    const to = e.key === "Home" ? 0 : e.key === "End" ? keys.length - 1 : step ? (i + step + keys.length) % keys.length : -1;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(keys[i]); return; }
    if (to < 0) return;
    e.preventDefault();
    pick(keys[to]);
    (wall.current?.children[to] as HTMLElement | undefined)?.focus();
  };
  const pick = (key: string | null) => {
    if (key === p.choice.key) return;
    cue("tap");
    p.onPick(key);
  };

  return (
    <div className="fc-rack" data-testid="flash-rack">
      <section className="fc-marquee" aria-label="Tonight's show">
        <Bulbs n={11} className="fc-marquee__bulbs" />
        <h2 data-testid="flash-dare">{p.taunt.title}</h2>
        <p>{p.taunt.sub}</p>
        <Bulbs n={11} className="fc-marquee__bulbs fc-marquee__bulbs--foot" />
      </section>

      <section className="fc-tonight" aria-label="Tonight's deck" data-testid="flash-tonight" data-key={p.choice.key ?? "mixed"}>
        <span className="fc-tag fc-tag--gold fc-tonight__kicker">Tonight&rsquo;s deck</span>
        <img className="fc-tonight__art" src={topicArt(p.choice.key)} alt="" width={132} height={176} />
        <div className="fc-tonight__body">
          <span className={`fc-tag fc-tonight__why${p.choice.why === "weak" ? " fc-tag--weak" : ""}`} data-testid="flash-tonight-why">
            {TONIGHT_WHY[p.choice.why]}
          </span>
          <h2 data-testid="flash-tonight-name">{name}</h2>
          <p className="fc-tonight__rung" data-testid="flash-tonight-rung">
            {set ? rungLine(set, cleared ? p.level ?? set.deck_count : null) : reviewLine(p.due)}
          </p>
          {set && (
            <span className="fc-tonight__stars">
              <Stars won={set.decks_completed} of={set.deck_count} />
              <span className="gm-sr">{set.decks_completed} of {set.deck_count} decks cleared</span>
            </span>
          )}
          <p className="fc-tonight__blurb">{topicBlurb(p.choice.key ?? "__mixed")}</p>
          <p className="fc-tonight__meta" data-testid="flash-tonight-meta">
            {cleared
              ? "Practice round: you cleared this topic, so it pays no Lumens."
              : `10 questions${set ? ", 6 right clears it" : ""} · 4 to 8 Lumens a card, ×3 on a run`}
          </p>
        </div>
        {set && cleared && (
          <div className="fc-rungs" role="radiogroup" aria-label="Replay a deck">
            {Array.from({ length: set.deck_count }, (_, i) => i + 1).map((lvl) => (
              <button key={lvl} type="button" role="radio" className="fc-rung" data-testid="flash-rung"
                aria-checked={(p.level ?? set.deck_count) === lvl} aria-label={`Deck ${lvl}, ${rungWord(lvl)}`}
                onClick={() => { cue("tap"); p.onLevel(lvl); }}>{lvl}</button>
            ))}
          </div>
        )}
        {p.note && <p className="fc-tonight__note" role="alert" data-testid="flash-note">{p.note}</p>}
        <div className="fc-tonight__go">
          <GameKey tone="gold" size="lg" block pulse={!p.busy} busy={p.busy} disabled={p.busy} data-testid="flash-start" onClick={p.onStart}>
            {p.busy ? "Raising the curtain" : "Start"}
          </GameKey>
        </div>
      </section>

      <div className="fc-host" aria-hidden="true">
        <img src="/brand/poses/wave.webp" alt="" width={148} height={148} />
        <i className="fc-iris__mark" />
      </div>

      <section className="fc-wall" aria-busy={!p.sets && !p.topicsFailed}>
        <h2 className="fc-wall__head">All decks {sets.length > 0 && <small>{sets.length} topics</small>}</h2>
        {p.topicsFailed && !p.sets ? (
          // The review mix is already Tonight's deck, so a wall of that one poster says nothing.
          <DoorSlip note={NOTES.decksFailed} as="h3" reload="blue" data-testid="flash-topics-failed" />
        ) : <ul className="fc-posters" role="radiogroup" aria-label="Pick a deck" ref={wall}>
          {keys.map((key, i) => {
            const s = sets[i - 1];
            const on = key === p.choice.key;
            const weak = !!key && p.weak.has(key) && !!s && !isLadderCleared(s.decks_completed, s.deck_count);
            // The review mix carries my forecast: it is the deck that acts on it.
            const bill = !s && !!fc;
            return (
              <li key={key ?? "mixed"} className={`fc-poster${bill ? " fc-poster--bill" : ""}`} role="radio" tabIndex={on ? 0 : -1} aria-checked={on}
                data-testid="flash-poster" data-key={key ?? "mixed"}
                aria-label={s ? `${s.label}, ${s.decks_completed} of ${s.deck_count} decks cleared${weak ? ", a weak spot" : ""}` : `Review mix. ${reviewLine(p.due)}${bill ? `. ${fc.headline}${fc.weekLine ? ` ${fc.weekLine}` : ""}` : ""}`}
                onClick={() => pick(key)} onKeyDown={(e) => walk(e, i)}>
                {weak && <span className="fc-tag fc-tag--weak fc-poster__flag">Weak spot</span>}
                <img className="fc-poster__art" src={topicArt(key)} alt="" width={132} height={165} loading={i < 12 ? "eager" : "lazy"} />
                {bill ? (
                  <span className="fc-bill" data-testid="flash-forecast">
                    <span className="fc-poster__name">Review mix</span>
                    <span className="fc-bill__recall"><small>about</small> {fc.recall}</span>
                    <span className="fc-bill__line">{fc.headline}</span>
                    {fc.weekLine && <span className="fc-bill__line fc-bill__slip" data-testid="flash-forecast-week">{fc.weekLine}</span>}
                  </span>
                ) : (
                  <span className="fc-poster__name">{s ? s.label : "Review mix"}</span>
                )}
                <span className="fc-poster__foot">
                  {s ? <><Stars won={s.decks_completed} of={s.deck_count} /><span>{s.decks_completed}/{s.deck_count}</span></> : <span>{p.due === undefined ? "due first" : p.due ? `${p.due} due` : "none due"}</span>}
                </span>
              </li>
            );
          })}
        </ul>}
      </section>
    </div>
  );
}
