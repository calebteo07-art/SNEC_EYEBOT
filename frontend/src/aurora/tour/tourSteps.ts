/* First-run grand tour — pure model. No React, no DOM: unit-tested directly
   (frontend/tests/tour_engine_test.mjs) and imported by the provider + overlay.
   All tour copy and anchors live here so they're editable in one place. */

export const TOUR_KEY = "eyebot_tour_seen";

export interface TourStep {
  id: string;
  /** pathname the user must be on for this step; the provider navigates here. */
  route: string;
  /** primary CSS selector to spotlight, or null for a centered card (no spotlight). */
  target: string | null;
  /** secondary selector tried if `target` never appears. */
  fallback?: string;
  title: string;
  body: string;
  /** anchor-wait timeout in ms (default 4000). */
  waitMs?: number;
  /** fire the celebratory confetti on this step (the finale). */
  confetti?: boolean;
}

export const TOUR_STEPS: TourStep[] = [
  { id: "welcome", route: "/homepage", target: null,
    title: "Welcome to EyeBot! \u{1F441}️",
    body: "I'm your Eyecon, your guide. Give me 60 seconds to show you around — then you'll get to make me your own." },
  { id: "modes", route: "/homepage", target: '[data-testid="free-play"]',
    title: "Your 3 ways to train \u{1F4AA}",
    body: "Tutor, Virtual Patients & Flashcards all live here — tap any card to dive straight in." },
  // The deck's two CLAIMABLE controls, and the reason they get a stop each: a readout a
  // student misreads costs nothing, but a button they never learn to press costs them the
  // Lumens behind it. The status bar and the rank strip are readouts — the League stop
  // already covers what the strip is telling them.
  { id: "quests", route: "/homepage", target: '[data-testid="quest-board"]',
    title: "Today's quests \u{1F3AF}",
    body: "Three every day, picked for you — the first one goes after your weakest topic. Finish one and a Claim button appears; tap it to bank the Lumens. A fresh set lands tomorrow." },
  { id: "chest", route: "/homepage", target: '[data-testid="chest-tile"]',
    title: "Open the daily chest",
    body: "One tap, once a day. It never pays Lumens directly — it drops a 2× earning boost on a short clock, or a streak freeze. Open it, then go and study while it runs." },
  { id: "streak", route: "/homepage", target: '[data-testid="streak-tile"]',
    title: "Keep the flame alive \u{1F525}",
    body: "Check in daily to grow your streak — weekdays count, weekends are rest days. Miss a weekday and a banked freeze covers you; miss another and it resets." },
  { id: "badges", route: "/homepage", target: '[data-testid="lumen-ladder"]',
    title: "Collect every badge",
    body: "Every Lumen you earn counts towards 20 collectible Eyecon badges — tap View to see the whole shelf, and watch the locked ones light up as you climb." },
  { id: "account", route: "/homepage", target: '[data-testid="hud-profile"]',
    title: "That's you, up top",
    body: "Your Eyecon will live here once you've built it — along with your account, password, and logout." },
  { id: "tutor", route: "/chat", target: ".tu-tray", fallback: '[data-testid="tutor-landing"]',
    title: "Meet your tutor \u{1F9E0}",
    body: "Ask any clinical question — answers stream in live and earn you Lumens. It coaches Socratically, never just hands over the answer." },
  { id: "cases", route: "/cases", target: '[data-testid="eye-chart"]', fallback: '[data-testid="hall"]',
    title: "Practice on real patients",
    body: "Your patients wait here. Press a part of the eye on the wall to see who has trouble with it, then call one in to take a history, examine, and get a scored debrief." },
  { id: "flashcards", route: "/flashcards", target: '[data-testid="flash-tonight"]', fallback: '[data-testid="flash-rack"]',
    title: "Tonight's deck ⚡",
    body: "Ten questions a round, scored the moment you answer. Keep the combo alive and the pot grows, and every card shows you why." },
  { id: "leaderboard", route: "/leaderboard", target: '[data-testid="tier-band"]', fallback: '[data-testid="leaderboard-root"]',
    title: "The League \u{1F3C6}",
    body: "Five divisions, Ember up to Prism. This week's Lumens set your rank, and finishing high enough promotes you — each division above pays a bigger multiplier on everything you earn." },
  // The staff room's board, not the deleted .cs-shell. A tour step whose target never matches
  // falls through to a centred card with no spotlight, which reads as a broken step
  // rather than an absent one.
  { id: "admin", route: "/admin", target: '[data-testid="sr-today-board"]', fallback: '[data-testid="sr-room"]',
    title: "Your staff room \u{1F4CA}",
    body: "As a trainer you also get the staff room here: who needs you today, where the cohort is weakest, and a folder for each student." },
  { id: "finish", route: "/homepage", target: null, confetti: true,
    title: "Tour complete! \u{1F389}",
    body: "Two quick things and you're in: build your Eyecon, then light your first streak." },
];

/** The steps shown for a given role. Students don't see the trainer/admin-only Admin dashboard
    stop; everyone else does. Order is preserved. */
export function activeSteps(role: string | undefined): TourStep[] {
  const staff = role === "trainer" || role === "admin";
  return TOUR_STEPS.filter((s) => s.id !== "admin" || staff);
}

export interface TourGateInput {
  isAuthenticated: boolean;
  customized: boolean | undefined;
  seen: boolean;
  pathname: string;
}

/** Whether the first-run tour should start right now. The tour is the first stop after the
    password step, so it runs while the Eyecon is still uncustomized — `customized === false`
    is SERVER truth and the per-account first-run signal
    (docs/superpowers/specs/2026-07-17-first-login-order-design.md). Strictly false:
    undefined = still loading ⇒ don't fire, mirroring CheckInGuard's flash-loop guard.
    Keying off the server flag rather than device-local `seen` alone also stops a returning
    student on a new device replaying the tour. */
export function shouldStartTour(i: TourGateInput): boolean {
  return (
    i.isAuthenticated === true &&
    i.customized === false &&
    i.seen === false &&
    i.pathname === "/homepage"
  );
}
