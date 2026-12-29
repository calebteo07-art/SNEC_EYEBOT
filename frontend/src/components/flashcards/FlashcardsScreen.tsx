"use client";
/* Flashcards, "the game-show stage" (docs/design-locks.md, Flashcards lock 2026-12-15).
 *
 * One stage, three views: the deck pick with the curtains shut, a round of ten with them
 * open, and the curtain call. This file owns what crosses a view: which deck, the one fetch
 * START makes, the forfeit on every way out of a round in play, the one save at the end and
 * what it paid. The scoring is the reducer in round.ts and the numbers are rules.ts; the
 * theatre itself is the shell's scene (components/game/Scene.tsx) and reads this screen's
 * state from the attributes on its root. */
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  flashcardsQuery, useFlashcardComplete, useFlashcardForecast, useFlashcardTopics, useReasonCheck, useReviewDue, type FlashcardItem,
} from "@/hooks/useFlashcards";
import { useProgress, type ProgressData } from "@/hooks/useProgress";
import { addXP, incrementTotalCards } from "@/lib/legacy/gamification";
import { createRoundForfeit, FORFEIT_LUMENS } from "@/aurora/lib/forfeitGuard";
import { leaveGuard } from "@/aurora/lib/leaveGuard";
import { isLadderCleared, nextLevel } from "@/aurora/lib/deckLadder";
import { nextIndex } from "@/aurora/lib/tutorGreeting";
import { useReward } from "@/aurora/rewards/RewardProvider";
import { grantAchievements } from "@/aurora/rewards/achieve";
import { useAuth } from "@/screens/AuthContext";
import { Sheet } from "@/components/craft/Sheet.tsx";
import { GameKey } from "@/components/game/GameKey.tsx";
import { flyLumens } from "@/components/game/flight.ts";
import { cue } from "@/lib/feedback.ts";
import { oneTimeId, sendForfeit } from "@/lib/rewards";
import {
  type Difficulty, type Flashcard, comboCallout, comboMultiplier, heatFor, hostLine, isRenderableCard,
  loadSessionCards, lumensPaid, roundPassed, sessionBonus, tonightsDeck, weakKeys,
} from "./rules.ts";
import { roundReducer, startRound, type RoundAction, type RoundState } from "./round.ts";
import { forecastView } from "./forecast.ts";
import { TAUNTS } from "./taunts.ts";
import { DeckPick, rungLine } from "./DeckPick.tsx";
import { Round } from "./Round.tsx";
import { CurtainCall, type Payout } from "./CurtainCall.tsx";
import type { Pose } from "./parts.tsx";

function toCard(c: FlashcardItem, i: number): Flashcard {
  return {
    id: i + 1, stem: c.stem, options: c.options, correct: c.correct, qtype: c.qtype,
    kind: c.kind, explanation: c.explanation, requiresExplanation: c.requires_explanation,
    tag: c.topic_tag, difficulty: (c.difficulty || "") as Difficulty | "",
    card_id: c.card_id,
  };
}

/** What the round in play is a round OF. */
interface Meta {
  key: string | null;
  /** The rung the server served (0 for the review deck and for hand-off cards). */
  served: number;
  deck: string;
  rung: string;
  /** Decks this topic had cleared before this round is saved, and how many it has. */
  done: number;
  count: number;
  drill: boolean;
}
const NO_META: Meta = { key: null, served: 0, deck: "", rung: "", done: 0, count: 0, drill: false };

type Dialog = null | "pause" | "switch" | "quit" | { leave: string };
type StageAction = RoundAction | { type: "start"; cards: Flashcard[] };
const stage = (s: RoundState, a: StageAction) => (a.type === "start" ? startRound(a.cards) : roundReducer(s, a));

const TAUNT_KEY = "eyebot_flash_taunt";
/** A different dare from last time. Read once, so a re-render never changes the marquee. */
function pickTaunt() {
  try {
    const last = Number(localStorage.getItem(TAUNT_KEY) ?? "-1");
    const idx = nextIndex(TAUNTS.length, Number.isFinite(last) ? last : -1, Math.random());
    localStorage.setItem(TAUNT_KEY, String(idx));
    return TAUNTS[idx];
  } catch {
    return TAUNTS[0];
  }
}

export function FlashcardsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  // A ref, so the exit below reads it without being set up again, which would fire it.
  const student = useRef<string | undefined>(undefined);
  student.current = user?.studentId;
  const { enqueue } = useReward();
  const { data: sets, isError: topicsFailed } = useFlashcardTopics();
  const { data: progress } = useProgress();
  const { data: due } = useReviewDue();
  const { data: forecastData } = useFlashcardForecast();
  const forecast = useMemo(() => forecastView(forecastData), [forecastData]);
  const reasonCheck = useReasonCheck();
  const { mutate: complete } = useFlashcardComplete();

  const query = useMemo(() => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search), []);
  const taunt = useMemo(pickTaunt, []);

  const [view, setView] = useState<"rack" | "round" | "call">("rack");
  const [round, dispatch] = useReducer(stage, [], startRound);
  const [meta, setMeta] = useState<Meta>(NO_META);
  const [epoch, setEpoch] = useState(0);
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [level, setLevel] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [payout, setPayout] = useState<Payout>({ state: "saving" });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const reasonScores = useRef<number[]>([]);
  const totalRef = useRef<HTMLLIElement>(null);

  // ── Tonight's deck: chosen for me until I press a poster. ──
  const weakTopics = progress?.weak_topics;
  const weak = useMemo(() => weakKeys(sets ?? [], weakTopics ?? []), [sets, weakTopics]);
  const auto = useMemo(() => tonightsDeck(sets ?? [], weakTopics ?? [], query.get("topic"), due), [sets, weakTopics, query, due]);
  const choice = picked !== undefined ? { key: picked, why: "picked" as const } : auto;

  const begin = (cards: Flashcard[], m: Meta) => {
    reasonScores.current = [];
    saved.current = false;
    receipt.current = oneTimeId();
    setNotes({});
    setPayout({ state: "saving" });
    setMeta(m);
    setEpoch((e) => e + 1);
    dispatch({ type: "start", cards });
    setView("round");
  };

  // ── START: exactly one deck is fetched, however many presses arrive. A ref, not the busy
  //    flag: two presses in one task both read the flag before it re-renders. ──
  const starting = useRef(false);
  const start = async (key: string | null) => {
    if (starting.current) return;
    const set = (sets ?? []).find((s) => s.topic_key === key);
    starting.current = true;
    setBusy(true);
    setNote(null);
    try {
      const cleared = !!set && isLadderCleared(set.decks_completed, set.deck_count);
      const raw = await qc.fetchQuery(flashcardsQuery(key, 10, cleared ? level ?? set!.deck_count : null));
      const cards = (Array.isArray(raw) ? raw : []).map(toCard).filter(isRenderableCard);
      if (cards.length === 0) {
        setNote(key ? "This deck has no cards yet. Pick another from the wall." : "Nothing is due for review. Pick a deck from the wall.");
        return;
      }
      const served = set ? raw[0]?.deck_level || nextLevel(set.decks_completed, set.deck_count) : 0;
      begin(cards, {
        key, served, deck: set ? set.label : "Review mix", rung: set ? rungLine(set, served) : "",
        done: set?.decks_completed ?? 0, count: set?.deck_count ?? 0, drill: false,
      });
    } catch {
      setNote("That deck did not load. Check your connection and press Start again.");
    } finally {
      starting.current = false;
      setBusy(false);
    }
  };

  // Cards handed over by the Tutor start at once; so does ?mode=review. Once, on arrival.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    const handoff = loadSessionCards();
    if (handoff.length > 0) begin(handoff, { ...NO_META, deck: "From your tutor" });
    else if (query.get("mode") === "review") void start(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── A round in play is forfeit on every way out, once. The same choke point as the old
  //    screen: Switch deck, Quit, a tab, Back, a refresh and a closed tab all go through
  //    guard.spend(), which says yes one time a round. ──
  const guard = useRef(createRoundForfeit()).current;
  const inPlay = view === "round" && round.phase !== "done" && round.cards.length > 0;
  useEffect(() => { guard.setActive(inPlay); }, [guard, inPlay]);
  useEffect(() => {
    if (!inPlay) return;
    leaveGuard.arm((href) => setDialog({ leave: href }));
    return () => leaveGuard.disarm();
  }, [inPlay]);
  useEffect(() => {
    const beacon = () => { if (guard.spend()) sendForfeit("/api/flashcards/forfeit", student.current); };
    window.addEventListener("pagehide", beacon);
    return () => { window.removeEventListener("pagehide", beacon); beacon(); };
  }, [guard]);
  /** My balance as the server last reported it, to tell what the next save pays. */
  const balance = useRef<number | null>(null);
  const chargeForfeit = () => {
    if (!guard.spend()) return;
    sendForfeit("/api/flashcards/forfeit", student.current);
    balance.current = null;
    qc.invalidateQueries({ queryKey: ["progress"] });
  };

  // ── Each scored card, once: its sound, and the local tally the old screens still read. ──
  const heard = useRef(0);
  useEffect(() => {
    const n = round.marks.length;
    if (n < heard.current) heard.current = 0;
    if (n === heard.current || round.phase === "roll" || round.phase === "reason") return;
    heard.current = n;
    const ok = round.marks[n - 1];
    cue(ok ? "correct" : "miss", ok ? Math.min(8, round.combo - 1) : 0);
    try { addXP(round.results[n - 1].score); incrementTotalCards(); } catch { /* storage is full or blocked */ }
  }, [round]);

  // ── The curtain call: one save a round. FINISH twice, or a re-render, saves once. ──
  const right = round.marks.filter(Boolean).length;
  const bonus = sessionBonus(round.marks.length ? right / round.marks.length : 0);
  const passed = roundPassed(right, round.marks.length);
  const practice = !!meta.key && meta.count > 0 && meta.done >= meta.count;
  const saved = useRef(false);
  // This round's one-time id. "Save again" sends the same one, so a save that landed without its
  // answer coming back is not paid a second time.
  const receipt = useRef("");
  const save = () => {
    if (saved.current) return;
    saved.current = true;
    setPayout({ state: "saving" });
    const sent = round.pot + bonus;
    // Kept for a second try: by then the balance on screen may already hold this round's pay.
    const before = balance.current ??= qc.getQueryData<ProgressData>(["progress"])?.xp ?? null;
    complete({
      receipt: receipt.current, student_id: student.current ?? "",
      results: round.results, xp_delta: sent,
      // The rung goes with a ladder deck only: the review deck spans topics and has none, and
      // a drill is not the deck.
      ...(meta.key && meta.served ? { topic_key: meta.key, ...(meta.drill ? {} : { level: meta.served }) } : {}),
    }, {
      onSuccess: (d) => {
        balance.current = d.xp > 0 ? d.xp : null;
        setPayout(practice ? { state: "practice" }
          : { state: "paid", lumens: lumensPaid({ sent, before, after: d.xp, practice }), cleared: d.cleared === true });
      },
      onError: () => { saved.current = false; setPayout({ state: "failed" }); },
    });
  };
  useEffect(() => {
    if (view !== "round" || round.phase !== "done") return;
    setView("call");
    try { addXP(bonus); } catch { /* as above */ }
    const ids: string[] = [];
    if (passed && !meta.drill) ids.push("first_deck");
    if (right === round.marks.length && right > 0 && !meta.drill) ids.push("perfect_deck");
    if (comboMultiplier(round.best) >= 3) ids.push("combo_godlike");
    grantAchievements(user?.studentId ?? "", ids).forEach(enqueue);
    save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, round.phase]);

  // Coins leave the tally for the HUD once the save has paid, and only then.
  const lumens = payout.state === "paid" ? payout.lumens : 0;
  useEffect(() => {
    if (view !== "call" || lumens <= 0) return;
    const r = totalRef.current?.getBoundingClientRect();
    if (r) flyLumens({ x: r.left + r.width / 2, y: r.top + r.height / 2, amount: lumens });
  }, [view, lumens]);

  const onReason = (cardId: number, stem: string, text: string, model: string) => {
    const id = `${epoch}:${cardId}`;
    reasonCheck.mutate({ question: stem, student_answer: text, correct_answer: model }, {
      onSuccess: (d) => {
        reasonScores.current.push(Math.max(0, Math.min(100, d.score)));
        setNotes((n) => ({ ...n, [id]: d.feedback }));
      },
      onError: () => setNotes((n) => ({ ...n, [id]: "Your reason could not be read this time. Keep going." })),
    });
  };

  const toRack = () => {
    try { sessionStorage.removeItem("eyebot_session"); } catch { /* private mode */ }
    setDialog(null);
    setPicked(undefined);
    setLevel(null);
    setNote(null);
    setView("rack");
  };
  const drill = () => {
    if (round.missed.length === 0) return;
    // The round just saved may have cleared this topic's last deck: the drill is then practice.
    const cleared = payout.state === "paid" && payout.cleared;
    begin(round.missed, { ...meta, deck: `${meta.deck} drill`, rung: "", done: meta.done + (cleared ? 1 : 0), drill: true });
  };
  const leave = (href: string) => { chargeForfeit(); setDialog(null); router.push(href); };

  // ── What the stage shows. The sign holds its old numbers through the drum roll, so the
  //    pot cannot give the verdict away. ──
  const held = round.phase === "roll" || round.phase === "reason";
  const shown = useRef({ combo: 0, pot: 0 });
  if (!held) shown.current = { combo: round.combo, pot: round.pot };
  const verdict = view === "round" && round.phase === "verdict" && round.correct !== null;
  const tierUp = verdict && round.correct === true
    && (comboMultiplier(round.combo) > comboMultiplier(round.combo - 1) || (round.combo >= 6 && round.combo % 2 === 0));
  const pose: Pose = verdict
    ? (round.correct ? (tierUp ? "cheer" : round.combo >= 2 ? "groove" : "rest") : "rest")
    : shown.current.combo >= 2 ? "groove" : "rest";
  const labels = useMemo(() => Object.fromEntries((sets ?? []).map((s) => [s.topic_key, s.label])), [sets]);
  const labelFor = (tag: string) => labels[tag] ?? ((tag || "general").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()));
  const reasonAvg = reasonScores.current.length
    ? Math.round(reasonScores.current.reduce((a, b) => a + b, 0) / reasonScores.current.length) : null;
  const hasRung = !!meta.key && meta.served > 0 && !meta.drill && !practice;
  const leaving = dialog !== null && typeof dialog === "object";
  const confirm = dialog === "switch" || dialog === "quit" || leaving;
  // The pause sheet hands over to a confirm by changing `dialog`. Sheet reports only a close I
  // ask for, and each sheet clears only its own dialog besides, so Switch deck and Quit keep
  // their confirm even if one of those two ever slips.
  const closePause = () => setDialog((d) => (d === "pause" ? null : d));
  const closeConfirm = () => setDialog((d) => (d === "switch" || d === "quit" || (d !== null && typeof d === "object") ? null : d));

  return (
    <>
    {/* Outside the stage: on an upright phone the stage scrolls, and the page heading stays put. */}
    <h1 className="gm-sr">Flashcards</h1>
    {/* The stage's signs and its darkened keys are the set's violet plates, which the lock names;
        Impeccable's palette rule is waived for them and every other rule still runs. */}
    <div className="fc" data-testid="flash-stage" data-impeccable-ignore="ai-color-palette" data-view={view === "call" ? "results" : view}
      data-curtain={view === "rack" ? "closed" : "open"} data-heat={view === "round" ? heatFor(shown.current.combo) : 0}
      data-crowd={verdict ? (round.correct ? "hop" : "duck") : view === "call" && passed ? "hop" : undefined}>
      {view === "rack" && (
        <DeckPick sets={sets} topicsFailed={topicsFailed} weak={weak} due={due} choice={choice} level={level} onLevel={setLevel}
          onPick={(key) => { setPicked(key); setLevel(null); setNote(null); }} onStart={() => void start(choice.key)}
          busy={busy} note={note} taunt={taunt} forecast={forecast} />
      )}
      {view === "round" && (
        <Round s={round} dispatch={dispatch} epoch={epoch} deck={meta.deck} rung={meta.rung} labelFor={labelFor}
          combo={shown.current.combo} pot={shown.current.pot}
          say={hostLine({ phase: round.phase, correct: round.correct, combo: round.combo, idx: round.idx, total: round.cards.length })}
          pose={pose} burst={tierUp ? comboCallout(round.combo)?.word ?? null : null}
          frozen={dialog !== null} onPause={() => setDialog("pause")}
          reasonNote={notes[`${epoch}:${round.cards[round.idx]?.id}`] ?? null} onReason={onReason} />
      )}
      {view === "call" && (
        <CurtainCall ref={totalRef} s={round} bonus={bonus} payout={payout} reasonAvg={reasonAvg}
          rung={hasRung ? { label: meta.deck, level: meta.served, of: meta.count, won: Math.min(meta.count, meta.done + 1) } : null}
          onRetry={save} onNewDeck={toRack} onDrill={drill} onDone={() => router.push("/homepage")} />
      )}

      <Sheet open={dialog === "pause"} onClose={closePause} title="Paused"
        actions={<>
          <GameKey tone="gold" block data-testid="flash-resume" onClick={() => setDialog(null)}>Resume</GameKey>
          <GameKey block data-testid="flash-switch" onClick={() => setDialog("switch")}>Switch deck</GameKey>
          <GameKey tone="danger" block data-testid="flash-quit" onClick={() => setDialog("quit")}>Quit</GameKey>
        </>}>
        <p>The round waits for you. Your combo and your pot are safe while you are here.</p>
      </Sheet>
      <Sheet open={confirm} onClose={closeConfirm}
        title={dialog === "switch" ? "Switch deck?" : dialog === "quit" ? "Quit the round?" : "Leave the round?"}
        actions={<>
          <GameKey tone="gold" block data-testid={leaving ? "flash-leave-cancel" : "flash-keep"} onClick={() => setDialog(null)}>Keep playing</GameKey>
          <GameKey tone="danger" block
            data-testid={dialog === "switch" ? "flash-switch-confirm" : dialog === "quit" ? "flash-quit-confirm" : "flash-leave-confirm"}
            onClick={() => {
              if (dialog === "switch") { chargeForfeit(); toRack(); }
              else if (dialog === "quit") leave("/homepage");
              else if (leaving) leave(dialog.leave);
            }}>
            {dialog === "switch" ? "Switch and lose" : "Leave and lose"} {FORFEIT_LUMENS}
          </GameKey>
        </>}>
        <p data-testid={leaving ? "flash-leave-overlay" : "flash-forfeit-copy"}>
          A round in play is forfeit if you leave it: this round ends and {FORFEIT_LUMENS} Lumens come off your stash.
        </p>
      </Sheet>
    </div>
    </>
  );
}
