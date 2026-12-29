"use client";
/* Starts the first-login tour once, keeps the student's pick from its last stop until the Studio
 * and the check-in are done, and replays the tour from the account sheet
 * (docs/design-locks.md, "Bring it into focus"). The rules are in tour.ts; this is their storage,
 * their network and their place in the app. CheckInGuard reads `running` and `opening`. */
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { leaveGuard } from "@/aurora/lib/leaveGuard";
import { CALLED_KEY, MODE_KEY, queueNumbers, type ConsultMode, type WaitingCase } from "@/components/waiting/queue.ts";
import { useAvatar } from "@/hooks/useAvatar";
import { useAuth } from "@/screens/AuthContext";
import { onboardingStage, resolveCustomized } from "@/screens/onboarding";
import { TURNS } from "./lines.ts";
import { closePick, keepPick, openPick, PICK_KEY, readPick, tourDue, TOUR_KEY, turnFor, type Door, type Go } from "./tour.ts";

const Tour = dynamic(() => import("./Tour.tsx").then((m) => m.Tour), { ssr: false });

const read = (key: string): string | null => {
  try { return typeof window === "undefined" ? null : localStorage.getItem(key); } catch { return null; }
};
const write = (key: string, value: string | null) => {
  try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* no storage: this page load only */ }
};
const consultMode = (): ConsultMode => (read(MODE_KEY) === "talk" ? "talk" : "type");

/** The student's patients, or null when nobody could say. */
async function readCases(): Promise<WaitingCase[] | null> {
  try {
    const res = await fetch("/api/cases", { credentials: "include", signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return ((await res.json()) as { cases?: WaitingCase[] }).cases ?? null;
  } catch {
    return null;
  }
}

export interface TourState {
  /** The first run is on screen: the guard redirects nobody and mounts nothing behind it. */
  running: boolean;
  /** This device has shown this student the tour. */
  seen: boolean;
  /** The kept pick is being opened: Home would only flash past. */
  opening: boolean;
  replay: () => void;
}

/** The default is safe: a guard outside the provider behaves as though no tour ever ran. */
const TourContext = createContext<TourState>({ running: false, seen: false, opening: false, replay: () => {} });
export const useTour = (): TourState => useContext(TourContext);

interface Mine {
  who: string | null;
  seen: boolean;
  run: "first" | "replay" | null;
  /** The kept pick gets one try per page load. */
  door: "shut" | "opening" | "tried";
}
const fresh = (who: string | null): Mine => ({ who, seen: read(TOUR_KEY) === "true", run: null, door: "shut" });

export function TourProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isCheckInDone, user } = useAuth();
  const { data: avatar, isPending } = useAvatar(isAuthenticated);
  const pathname = usePathname();
  const router = useRouter();
  const who = user?.studentId ?? null;
  const turn = turnFor(user?.role, user?.studentRole);
  const mustChangePassword = user?.mustChangePassword === true;

  const [mine, setMine] = useState<Mine>(() => fresh(who));
  const [cases, setCases] = useState<WaitingCase[] | null>(null);
  /* Someone else signed in without a page load: none of this is theirs. */
  if (mine.who !== who) {
    setMine(fresh(who));
    setCases(null);
  }

  /* ── The first run ── */
  const due = tourDue({ signedIn: isAuthenticated && who !== null, mustChangePassword, customized: avatar?.customized, seen: mine.seen, pathname });
  useEffect(() => {
    if (!due) return;
    write(TOUR_KEY, "true"); // at the start, so a reload or a closed tab never brings it back
    setMine((m) => ({ ...m, seen: true, run: "first" }));
  }, [due]);

  const on = isAuthenticated && mine.run !== null;
  useEffect(() => {
    if (!on || turn === "staff") return;
    let live = true;
    void readCases().then((list) => { if (live) setCases(list); });
    return () => { live = false; };
  }, [on, turn]);

  /* ── The pick ── */
  const travel = useCallback((door: Door) => {
    const { caseId } = TURNS[turn];
    if (!door.load) { router.push(door.href); return; }
    try { if (caseId) sessionStorage.setItem(CALLED_KEY, caseId); } catch { /* private mode */ }
    window.location.assign(door.href);
  }, [router, turn]);

  const end = useCallback(() => setMine((m) => ({ ...m, run: null })), []);
  const go = (pick: Go) => {
    if (mine.run === "first") {
      if (who) write(PICK_KEY, keepPick(who, pick));
      end();
      return;
    }
    const door = closePick(pick, turn, cases, consultMode());
    // A round in play still asks before it is left. It leaves without a page load, so a patient
    // waits in the waiting room instead.
    if (leaveGuard.intercept(door.load ? "/cases" : door.href)) { end(); return; }
    if (!door.load) end();
    travel(door);
  };

  const stage = onboardingStage({ mustChangePassword, customized: resolveCustomized(isPending, avatar?.customized), tourSeen: mine.seen, isCheckInDone });
  const held = isAuthenticated && stage === "app" && pathname === "/homepage" && mine.door === "shut" ? readPick(read(PICK_KEY), who ?? undefined) : null;
  useEffect(() => {
    if (!held || !who) return;
    setMine((m) => ({ ...m, door: "opening" }));
    void (async () => {
      const door = openPick(held, turn, held === "patient" ? await readCases() : null, consultMode());
      const still = readPick(read(PICK_KEY), who) === held; // signed out meanwhile, or opened in another tab
      if (door !== "wait" && still) write(PICK_KEY, null);
      if (typeof door === "string" || !still) setMine((m) => ({ ...m, door: "tried" }));
      else travel(door);
    })();
  }, [held, who, turn, travel]);
  useEffect(() => {
    if (pathname !== "/homepage") setMine((m) => (m.door === "opening" ? { ...m, door: "tried" } : m));
  }, [pathname]);
  // The browser's back button can bring this page back exactly as it left.
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) setMine((m) => ({ ...m, run: null, door: "tried" })); };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);

  const replay = useCallback(() => setMine((m) => ({ ...m, run: "replay" })), []);
  const running = on && mine.run === "first";
  const opening = held !== null || (isAuthenticated && mine.door === "opening");
  const state = useMemo(() => ({ running, seen: mine.seen, opening, replay }), [running, mine.seen, opening, replay]);
  const number = useMemo(() => queueNumbers(cases ?? []).get(TURNS[turn].caseId ?? ""), [cases, turn]);

  return (
    <TourContext.Provider value={state}>
      {children}
      {on ? <Tour turn={turn} replay={mine.run === "replay"} number={number} onSkip={end} onGo={go} /> : null}
    </TourContext.Provider>
  );
}
