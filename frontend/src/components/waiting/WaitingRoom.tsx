"use client";
/* Patients, "the clinic waiting room" (docs/design-locks.md, locked 2026-12-15). A seafoam and
 * tangerine daylight hall seen face on: clinic signs on a rod, the eye chart and the red LED
 * queue board on the wall, rows of patients holding paper tickets, and the counter where you
 * call one in. Its job: pick the next patient, and see at a glance how far through the clinic
 * you are. One primary key, CALL IN, for the picked patient.
 *
 * Reads GET /api/cases and, best effort, /api/cases/topics, unchanged. The rules (numbers,
 * rows, picks, tallies, counts, where a call goes) are queue.ts; the lens and the search are
 * caseFilter's. */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { ALL_LENS, filterCases, toggleRegion, toggleTopic, type ApiTopic, type Lens, type RegionId } from "@/aurora/lib/caseFilter";
import { DoorCard } from "@/components/lost/DoorCard.tsx";
import { NOTES } from "@/components/lost/lostModel.ts";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk } from "@/components/game/motion.ts";
import { cue } from "@/lib/feedback.ts";
import {
  arrivalPick, CALLED_KEY, callable, clinicSigns, consultUrl, lensName, MODE_KEY, queueNumbers,
  regionCounts, repick, tally, visibleRows, type ConsultMode, type WaitingCase,
} from "./queue.ts";
import { Board } from "./Board.tsx";
import { Counter } from "./Counter.tsx";
import { EyeChart } from "./EyeChart.tsx";
import { Hall } from "./Hall.tsx";
import { Kiosk } from "./Kiosk.tsx";
import { Signs } from "./Signs.tsx";

/* A phone on its side has no wall to spare: the chart becomes the first thing in the hall. */
const SIDEWAYS = "(pointer: coarse) and (orientation: landscape) and (max-height: 520px)";
function subscribeSideways(onChange: () => void) {
  const mq = window.matchMedia(SIDEWAYS);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const isSideways = () => window.matchMedia(SIDEWAYS).matches;

/* The patient walks to the door before the consult room loads. */
const WALK_MS = 1500;

function readCalled(): string | null {
  try { return sessionStorage.getItem(CALLED_KEY); } catch { return null; }
}

export function WaitingRoom() {
  const [cases, setCases] = useState<WaitingCase[]>([]);
  const [topics, setTopics] = useState<ApiTopic[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [lens, setLens] = useState<Lens>(ALL_LENS);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const [calling, setCalling] = useState<string | null>(null);
  // Type or Talk, remembered, and read after mount so the server's first paint and the
  // browser's agree.
  const [mode, setMode] = useState<ConsultMode>("type");
  const sideways = useSyncExternalStore(subscribeSideways, isSideways, () => false);

  useEffect(() => {
    try { if (localStorage.getItem(MODE_KEY) === "talk") setMode("talk"); } catch { /* no storage */ }
  }, []);

  useEffect(() => {
    let live = true;
    fetch("/api/cases", { credentials: "include" })
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((data: { cases?: WaitingCase[] }) => {
        if (!live) return;
        const list = data.cases ?? [];
        setCases(list);
        setPicked(arrivalPick(list, readCalled()));
      })
      .catch(() => { if (live) setFailed(true); })
      .finally(() => { if (live) setLoading(false); });
    // The clinic signs' canonical order. Best effort: without it the signs come from the
    // cases themselves (caseFilter.topicChips), so the room never waits on it.
    fetch("/api/cases/topics", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { topics?: ApiTopic[] } | null) => { if (live) setTopics(data?.topics ?? null); })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  // Back from the consult room by the browser's back button, the page can come back from
  // the back-forward cache mid-call: the patient is back in the chair.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setCalling(null); };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);

  const numbers = useMemo(() => queueNumbers(cases), [cases]);
  const signs = useMemo(() => clinicSigns(topics, cases), [topics, cases]);
  const counts = useMemo(() => regionCounts(cases), [cases]);
  const lensed = useMemo(() => filterCases(cases, lens), [cases, lens]);
  const rows = useMemo(() => visibleRows(cases, lens, query), [cases, lens, query]);
  const board = useMemo(() => tally(lensed), [lensed]);
  const pickedCase = useMemo(() => cases.find((c) => c.case_id === picked), [cases, picked]);

  // A lens or a search that hides the pick moves it to the first callable patient on show.
  const look = useCallback((nextLens: Lens, nextQuery: string) => {
    setLens(nextLens);
    setQuery(nextQuery);
    setPicked((p) => repick(p, visibleRows(cases, nextLens, nextQuery)));
  }, [cases]);

  const pick = useCallback((c: WaitingCase) => {
    if (!callable(c) || calling) return;
    cue("tap");
    setPicked(c.case_id);
  }, [calling]);

  const chooseMode = (next: ConsultMode) => {
    setMode(next);
    try { localStorage.setItem(MODE_KEY, next); } catch { /* no storage */ }
  };

  const callIn = () => {
    const c = pickedCase;
    if (!callable(c) || !c || calling) return;
    const url = consultUrl(c.case_id, mode);
    try { sessionStorage.setItem(CALLED_KEY, c.case_id); } catch { /* private mode */ }
    cue("correct");
    setCalling(c.case_id);
    // A full page load on purpose: a page's microphone permission is fixed when it loads, and
    // only the consult room's own page is allowed one (next.config.ts).
    if (!motionOk()) { window.location.assign(url); return; }
    window.setTimeout(() => window.location.assign(url), WALK_MS);
  };

  const lit = lens.region !== "all" ? (lens.region as RegionId) : null;
  const name = lensName(lens, signs);
  const chart = (
    <EyeChart lit={lit} counts={counts} onPress={(id) => { cue("tap"); look(toggleRegion(lens, id), query); }} />
  );

  let hall;
  if (loading) {
    hall = <p className="wr-note" role="status">Calling the clinic in…</p>;
  } else if (failed) {
    hall = <DoorCard note={NOTES.casesFailed} data-testid="cases-failed" />;
  } else if (!cases.length) {
    hall = <DoorCard note={NOTES.casesEmpty} data-testid="cases-empty"><GameKey tone="gold" href="/flashcards">Practise in Cards</GameKey></DoorCard>;
  } else if (!lensed.length) {
    hall = (
      <div className="wr-none" data-testid="nobody">
        <p>Nobody is waiting with {name} yet.</p>
        <GameKey onClick={() => look(ALL_LENS, query)}>Whole clinic</GameKey>
      </div>
    );
  } else if (!rows.length) {
    hall = (
      <div className="wr-none" data-testid="no-match">
        <p>No patient matches “{query}”{lit || lens.topic ? ` in ${name}` : ""}.</p>
        <GameKey onClick={() => look(lens, "")}>Clear the search</GameKey>
      </div>
    );
  } else {
    hall = <Hall rows={rows} numbers={numbers} picked={picked} called={calling} onPick={pick} />;
  }

  // Nobody to pick: the signs, the chart, the search and the counter have no job, so they
  // leave, and the card stands under the board and the consult room's door.
  const shut = !loading && !cases.length;

  return (
    <div className="wr" data-shut={shut || undefined} data-calling={calling ? "true" : undefined} data-testid="waiting-room">
      <h1 className="gm-sr">The waiting room</h1>
      {shut ? null : <Signs
        signs={signs}
        total={cases.length}
        topic={lens.topic}
        whole={lens.topic === null && lens.region === "all"}
        onWhole={() => { cue("tap"); look(ALL_LENS, query); }}
        onSign={(key) => { cue("tap"); look(toggleTopic(lens, key), query); }}
      />}
      <div className="wr-wall">
        {sideways || shut ? null : chart}
        {shut ? null : <Kiosk query={query} onQuery={(q) => look(lens, q)} />}
        <Board
          num={pickedCase ? numbers.get(pickedCase.case_id) : undefined}
          calling={!!calling}
          waiting={failed ? null : board.waiting}
          seen={failed ? null : board.seen}
          lens={name}
        />
        <div className="wr-door" aria-hidden="true">
          <span className="wr-door__sign">Consult room</span>
          <span className="wr-door__leaf"><i className="wr-door__port" /><i className="wr-door__handle" /></span>
        </div>
        {/* The door to the practice day (/cases/day, docs/design-locks.md, `solo`): a plate
            on the wall, never gold. CALL IN stays this room's one primary key. */}
        <Link href="/cases/day" className="wr-day" data-testid="day-door">
          <span><b>A day in the clinic</b> <small>a practice day</small></span>
          <i className="wr-day__go" aria-hidden="true" />
        </Link>
      </div>
      <div className="wr-hall" role="group" aria-label="Patients waiting" data-testid="hall">
        {sideways && !shut ? chart : null}
        {hall}
      </div>
      {shut ? null : <Counter
        c={pickedCase}
        num={pickedCase ? numbers.get(pickedCase.case_id) : undefined}
        mode={mode}
        calling={!!calling}
        onMode={chooseMode}
        onCall={callIn}
      />}
    </div>
  );
}
