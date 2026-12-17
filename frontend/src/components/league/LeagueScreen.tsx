"use client";
/* The League (/leaderboard), "Starlane Duel" (docs/design-locks.md, Phase 6). One cockpit
 * display, the panel: the duel against the student just ahead, Iris on comms, every ship in its
 * lane. Beside it, my league card with the one gold key, and the whole cohort.
 *
 * Every decision is in league.ts; this file reads the board, keeps the two memories the lock
 * asks for (the lane order I last saw, for the overtake call, and the day the opening last
 * played) and runs the opening's clock. The lanes, the duel and the call always come from the
 * UNFILTERED read: a role tab narrows the cohort list and nothing else. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLeaderboard, useLeagueResult, type LeaderboardEntry } from "@/hooks/useLeaderboard";
import { apiErrorMessage } from "@/aurora/lib/apiError";
import { EmptyState, ErrorState } from "@/components/craft/States.tsx";
import { useIdlePause } from "@/components/craft/useIdlePause.ts";
import { GameKey } from "@/components/game/GameKey.tsx";
import { motionOk } from "@/components/game/motion.ts";
import { playSound } from "@/lib/sound.ts";
import {
  OPENING_KEY, SEEN_KEY, TOP_DIVISION, chase, commsCall, countdownLabel, lanePosition, laneWindow, leagueRanks,
  leagueRound, msToWeekClose, nameIn, nextDivisionName, nextRungPayoff, ord, overtakes, readSeen, sgtDay,
  shipsOf, sinceLabel, toPass, weekKey, zoneOf,
} from "./league.ts";
import { Cohort } from "./Cohort.tsx";
import { Calls, Comms, IrisLine } from "./Comms.tsx";
import { Clock, Duel, DuelLoading } from "./Duel.tsx";
import { HelpSheet } from "./HelpSheet.tsx";
import { LeagueCard, type Standing } from "./LeagueCard.tsx";
import { Lanes, priorLanes } from "./Lanes.tsx";
import { StudentCard, type CardTarget } from "./StudentCard.tsx";
import { G, clockFace, leagueName, spokenSpan, tierOf, useFit } from "./parts.tsx";

/* hold: today's opening is next, held on its first frame until the board is fresh. wait: a later
   visit's board at rest, with no call yet. Then opening or settle runs, and settled is rest. */
type Phase = "hold" | "wait" | "opening" | "settle" | "settled";
/* The opening's clock (the lock's Motion timeline): the last thing lands at 2.9 s, or at 3.35 s
   when overtakes wait for their swaps; a later visit settles in 0.4 s, or 1.35 s with a call. */
const RUN_MS = { opening: [2900, 3350], settle: [400, 1350] } as const;
/* When Iris's call lands in each run, without and with swaps: the comms line's start in
   league.css (1.6 s, 2.85 s in the opening; at once, 0.8 s in a settle). */
const CALL_MS = { opening: [1600, 2850], settle: [0, 800] } as const;
const CLASH_MS = 1050;
const REST_MS = 10_000;
/* How long a visit waits for a fresh read before it trusts the board it already has. */
const FRESH_MS = 2500;

const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: no memory, no call */ } },
};

/** The round clock, read again every 30 s. Its own component, so the tick redraws the clock
 *  and nothing else: every lane and every cohort row's Eyecon stays put. */
function RoundClock({ loading }: { loading: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const ms = msToWeekClose(new Date(now));
  return <Clock face={loading ? null : clockFace(countdownLabel(ms))} spoken={loading ? null : spokenSpan(ms)} />;
}

/** This SGT week's Monday 00:00, in ms. */
const weekStartMs = (now: Date) => Date.parse(`${weekKey(now)}T00:00:00+08:00`);

/** The cockpit display. Its loops pause when it scrolls out of view or the tab hides. */
function Panel({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useIdlePause(ref);
  return <section ref={ref} className="du-panel" aria-label={label}>{children}</section>;
}

export function LeagueScreen() {
  const board = useLeaderboard();
  const [role, setRole] = useState<string | null>(null);
  const list = useLeaderboard(role);
  const fit = useFit();
  // The Monday ceremony opens over this screen; while its dialog is up, the opening waits for it
  // to go, so it is not spent behind it. Only an actual result holds it, never the read itself.
  const ceremony = useLeagueResult(false);
  const ceremonyUp = !!ceremony.data;

  // The first frame is decided before the first paint: the settled frame under reduced motion,
  // today's opening held on its first frame, or a later visit's board at rest. Never the final
  // frame, then a blank, then a replay.
  const [phase, setPhase] = useState<Phase>(() => (!motionOk() ? "settled"
    : store.get(OPENING_KEY) !== sgtDay(new Date()) ? "hold" : "wait"));
  const [decided, setDecided] = useState(false);
  const [cold, setCold] = useState(false);
  const [landed, setLanded] = useState(false);
  const [late, setLate] = useState(false);
  const [rest, setRest] = useState(false);
  const [card, setCard] = useState<CardTarget | null>(null);
  const [help, setHelp] = useState(false);
  // What this device saw last time, read once: a refetch never replays a call.
  const [mountedAt] = useState(() => Date.now());
  const [rawSeen] = useState(() => store.get(SEEN_KEY));
  const [weekStart] = useState(() => weekStartMs(new Date()));

  useEffect(() => {
    const t = setTimeout(() => setLate(true), FRESH_MS);
    return () => clearTimeout(t);
  }, []);

  // The board is persisted (IndexedDB, 24 h), so at mount it is usually my last visit's read. One
  // from before this week's Monday 00:00 SGT is last week's race and is never drawn as this one:
  // it reads as loading. The race is decided on a read made since this screen opened (or one too
  // young for the mount to refetch), or, after FRESH_MS, on whatever board there is.
  const usable = !!board.data && board.dataUpdatedAt >= weekStart;
  const d = usable ? board.data : undefined;
  const fresh = board.isFetchedAfterMount || (usable && !board.isStale);
  // A failed background read keeps the board I have: the error plate is for no board at all.
  const failed = !d && board.isError;
  const loading = !d && !failed;
  const division = d ? Math.max(1, Math.min(TOP_DIVISION, Math.trunc(Number(d.division) || 1))) : 1;
  const league = leagueName(division);
  // The board's own week, from when it was read: the payload carries none, and the clock at
  // settle can already be next week's.
  const week = d ? weekKey(new Date(board.dataUpdatedAt)) : null;

  const race = useMemo(() => {
    if (!d || !week) return null;
    const ships = shipsOf(d.entries, division);
    const me = d.you_hidden ? null : ships.find((s) => s.is_you) ?? null;
    const next = nextDivisionName(division);
    const top = next === null;
    const promote = Math.max(0, d.promote_count || 0);
    const round = leagueRound(d.division_multiplier);
    const payoff = nextRungPayoff(division, d.division_multipliers ?? []);
    const ch = chase(ships, me, { promote, top, round, league, next, nextMult: payoff?.mult ?? null });
    const zone = zoneOf(ships, promote);
    const scale = lanePosition(ships, { zone, promote, round, top });
    const rival = ch?.rival ?? null;
    const seen = readSeen(rawSeen, week, division);
    const order = ships.map((s) => s.name);
    const calls = overtakes(seen?.order ?? null, order, me?.name);
    const call = ch && me ? commsCall({ chase: ch, calls, ships, me, zone, round, since: seen ? sinceLabel(seen.at, mountedAt) : null }) : null;
    return { ships, me, next, top, promote, round, ch, zone, scale, rival, seen, order, call };
  }, [d, week, division, league, rawSeen, mountedAt]);

  const items = useMemo(() => (race ? laneWindow(race.ships, { me: race.me, rival: race.rival, max: fit.short ? 5 : fit.phone ? 7 : 9 }) : []),
    [race, fit.short, fit.phone]);
  const prior = useMemo(() => priorLanes(race?.seen?.order ?? null, race?.order ?? []), [race]);
  // A ship that changed places since my last visit swaps lanes, so nothing claims a place
  // until it has.
  const swaps = items.some((it) => it.kind === "lane" && (prior.get(it.ship.name) ?? it.ship.lane) !== it.ship.lane);
  const hasDuel = !!race?.me && race.ch?.kind !== "solo";
  const timing = useRef({ swaps, hasDuel });
  timing.current = { swaps, hasDuel };

  // Decide once, on the fresh read, before it paints: the held opening runs (and today's is
  // spent), a later visit settles. No board at all, or an empty one, comes straight to rest.
  const shown = useRef(false);
  useLayoutEffect(() => {
    if (decided) return;
    if (failed) { setDecided(true); setPhase("settled"); return; }
    if (!d || !(fresh || late) || ceremonyUp) return;
    setDecided(true);
    if (d.entries.length === 0) setPhase("settled");
    else if (phase === "hold") {
      store.set(OPENING_KEY, sgtDay(new Date()));
      setPhase("opening");
    } else if (phase === "wait") {
      // The ships fade in only when no board stood there while the read was fresh.
      setCold(!shown.current);
      setPhase("settle");
    }
  }, [decided, failed, d, fresh, late, ceremonyUp, phase]);
  // After the decision above: was a board on screen before this commit?
  useLayoutEffect(() => { shown.current = !!d; });

  // Run it, and let any tap, wheel, swipe or key jump to the end. (A plain scroll event is left
  // out on purpose: the cohort list scrolling itself to my row would end the opening at once.)
  useEffect(() => {
    if (phase !== "opening" && phase !== "settle") return;
    const { swaps: sw, hasDuel: duel } = timing.current;
    const end = () => setPhase("settled");
    const t = setTimeout(end, RUN_MS[phase][sw ? 1 : 0]);
    const clash = phase === "opening" && duel ? setTimeout(() => playSound("clash"), CLASH_MS) : null;
    const opts = { capture: true, passive: true } as const;
    const evs = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    evs.forEach((ev) => window.addEventListener(ev, end, opts));
    return () => {
      clearTimeout(t);
      if (clash) clearTimeout(clash);
      evs.forEach((ev) => window.removeEventListener(ev, end, opts));
    };
  }, [phase]);

  // Iris's call lands once: as the run reaches it, at once when the run is cut short, and a tick
  // after the decision under reduced motion, so the live region is in the page before it speaks.
  useEffect(() => {
    if (!decided || landed) return;
    const at = phase === "opening" || phase === "settle" ? CALL_MS[phase][timing.current.swaps ? 1 : 0] : 0;
    const t = setTimeout(() => setLanded(true), at);
    return () => clearTimeout(t);
  }, [decided, landed, phase]);

  // Every idle loop stops 10 s after the screen comes to rest.
  useEffect(() => {
    if (phase !== "settled") return;
    const t = setTimeout(() => setRest(true), REST_MS);
    return () => clearTimeout(t);
  }, [phase]);

  // Once the call has shown, this order is what I have seen: only from the unfiltered read the
  // race was decided on, and filed under the week that board was read in.
  const orderKey = race?.order.join("\n") ?? null;
  useEffect(() => {
    if (phase !== "settled" || !decided || orderKey === null || !week) return;
    store.set(SEEN_KEY, JSON.stringify({ week, division, order: orderKey ? orderKey.split("\n") : [], at: Date.now() }));
  }, [phase, decided, orderKey, week, division]);

  const clock = <RoundClock loading={loading} />;

  const goKey = (cls: string) => (
    <GameKey tone="gold" size={fit.short || fit.sideways ? "md" : "lg"} href="/flashcards" className={`du-go ${cls}`} data-testid="league-key">
      {G.cards}Earn in Cards
    </GameKey>
  );

  /* A student's card: their own place in their own league, and what it takes to pass them when
     they are ahead of me in mine. A row from a role view is matched back to the full board. */
  const openCard = (picked: LeaderboardEntry) => {
    if (!d || !race) return;
    const e = d.entries.includes(picked) ? picked
      : d.entries.find((x) => x.name === picked.name && x.division === picked.division && x.xp === picked.xp && x.role === picked.role) ?? picked;
    const place = leagueRanks(d.entries, e.division).get(e) ?? null;
    const ship = e.division === division && place ? race.ships[place - 1] : null;
    const ahead = !!(ship && race.me && e.xp > 0 && place && place < race.me.lane);
    setCard({
      entry: e,
      place: e.xp > 0 ? place : null,
      gap: ahead && ship && race.me ? toPass(race.me, ship) : null,
      called: ship ? nameIn(ship, race.ships) : e.name,
    });
  };

  const counts = useMemo(() => {
    if (!d) return null;
    const c: Record<string, number> = {};
    for (const e of d.entries) c[e.role] = (c[e.role] ?? 0) + 1;
    return c;
  }, [d]);
  const roles = d?.roles?.length ? d.roles : counts ? Object.keys(counts).sort() : [];
  const listed = role === null ? d?.entries ?? null : list.isPlaceholderData || !list.data ? null : list.data.entries;

  // The key waits at the foot of the screen on a phone, upright or on its side.
  const stick = fit.phone || fit.sideways;
  let body: ReactNode;
  if (failed) {
    body = (
      <div className="du-plate" data-tier="volt">
        <ErrorState title="The League didn’t load"
          action={<GameKey onClick={() => { void board.refetch(); }}>Try again</GameKey>}>
          {apiErrorMessage("Couldn’t load the board")}
        </ErrorState>
      </div>
    );
  } else if (d && d.entries.length === 0) {
    body = (
      <div className="du-plate" data-tier={tierOf(division)}>
        <EmptyState title="Nobody is on the board yet" art="/brand/iris.png"
          action={goKey("")}>
          The race starts with the first Lumen anyone earns this week. It could be yours.
        </EmptyState>
      </div>
    );
  } else {
    const r = race;
    const ch = r?.ch ?? null;
    const me = r?.me ?? null;
    const allZero = !!r && r.ships.length > 0 && r.ships.every((s) => s.xp <= 0);
    const standing: Standing | null = !r || !me ? null : {
      kind: allZero ? "monday" : me.xp <= 0 ? "grid" : "placed",
      place: allZero ? String(r.ships.length) : me.xp <= 0 ? "On the grid" : ord(me.lane),
      pool: r.ships.length,
      league,
      scored: r.ships.filter((s) => s.xp > 0).length,
      cohortRank: me.rank,
      cohort: d?.entries.length ?? 0,
    };
    const chips = landed ? r?.call?.chips ?? [] : [];
    body = (
      <>
        <Panel label={loading ? "The league race" : `${league} league race`}>
          {loading ? <DuelLoading clock={clock} />
            : me && ch && r && hasDuel ? (
              <Duel me={me} ch={ch} ships={r.ships} clock={clock} onRival={(s) => {
                const e = d?.entries.filter((x) => x.division === division)[s.lane - 1];
                if (e) openCard(e);
              }} />
            ) : null}
          {loading || r?.call ? (
            <Comms threat={landed && !!ch?.threat} calls={fit.phone ? null : <Calls chips={chips} where="comms" />}>
              {landed && r?.call ? <IrisLine line={r.call.line} /> : null}
            </Comms>
          ) : null}
          {r ? (
            <Lanes ships={r.ships} items={items} scale={r.scale} me={me} rival={r.rival} zone={r.zone}
              promote={r.promote} top={r.top} league={league} next={r.next} chasing={ch?.kind === "pass"}
              threat={!!ch?.threat} prior={prior} />
          ) : (
            <Lanes ships={[]} items={[]} scale={null} me={null} rival={null} zone={0} promote={0} top={false}
              league={league} next={null} loading />
          )}
        </Panel>
        {stick && goKey("du-go--stick")}
        <div className="du-side">
          <LeagueCard division={division} league={league} loading={loading}
            mult={d ? d.division_multiplier : null} multipliers={d?.division_multipliers ?? []}
            standing={standing} sub={me ? ch?.sub ?? null : null}
            calls={fit.phone ? <Calls chips={chips} where="card" /> : null}
            keyEl={stick ? null : goKey("")} onHelp={() => setHelp(true)} />
          <Cohort entries={listed} total={d ? d.entries.length : null} counts={counts} roles={roles}
            role={role} onRole={setRole} onOpen={openCard} phone={fit.phone} loading={loading}
            failed={role !== null && list.isError} />
        </div>
      </>
    );
  }

  return (
    // The violet night and the rival's magenta are the locked palette (League lock, Palette),
    // which Impeccable's palette rule reads as an AI gradient; that one rule is waived here.
    <div className="du" data-testid="league-root" data-impeccable-ignore="ai-color-palette" data-phase={phase} data-swaps={swaps || undefined}
      data-cold={cold || undefined} data-rest={rest || undefined} data-short={fit.tight ? "tight" : fit.short || undefined} aria-busy={loading || undefined}>
      <h1 className="gm-sr">The League{d ? `: ${league}` : ""}</h1>
      {body}
      <StudentCard target={card} onClose={() => setCard(null)} />
      <HelpSheet open={help} onClose={() => setHelp(false)} multipliers={d?.division_multipliers ?? []}
        promote={race ? race.promote : null} top={!!race?.top} league={league} />
    </div>
  );
}
