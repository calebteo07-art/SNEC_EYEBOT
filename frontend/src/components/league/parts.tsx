"use client";
/* The small pieces every part of the League shares: the glyphs, a student's face, a pilot on
 * a targeting ring, and the phone/laptop read the lane window needs. Everything the screen
 * DECIDES lives in league.ts; this file only draws. */
import { useSyncExternalStore, type ReactNode } from "react";
import { Eyecon } from "@/aurora/avatar/Eyecon";
import type { AvatarConfig } from "@/aurora/avatar/axes.generated";
import { cx } from "@/components/craft/cx.ts";
import { DIVISION_NAMES, TOP_DIVISION } from "./league.ts";

type Avatar = Partial<AvatarConfig> | null | undefined;

const svg = (children: ReactNode, extra: Record<string, string | number> = {}) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false" {...extra}>
    {children}
  </svg>
);
export const G = {
  cards: svg(<><rect x="3.5" y="6" width="11" height="15" rx="2" transform="rotate(-10 9 13.5)" /><rect x="9.5" y="3.5" width="11" height="15" rx="2" /></>, { strokeWidth: 2.6 }),
  up: svg(<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />, { strokeWidth: 3.2 }),
  down: svg(<path d="M12 5v14M5.5 12.5 12 19l6.5-6.5" />, { strokeWidth: 3.2 }),
  swap: svg(<path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5" />, { strokeWidth: 3 }),
  shield: svg(<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />, { strokeWidth: 2.8 }),
  alert: svg(<><path d="M12 3.5 21.5 20h-19z" /><path d="M12 10v4.5M12 17.5v.5" /></>, { strokeWidth: 2.8 }),
  skip: svg(<path d="M5 5l9 7-9 7zM18 5v14" />, { strokeWidth: 2.8 }),
  play: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M7 4.5v15l12-7.5z" /></svg>
  ),
  /* The small marks the type would carry, drawn: the face subset has no ▲ ▼ →, and the
     fallback face draws them a size bigger than the digits beside them. */
  rise: <svg className="du-mark" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true" focusable="false"><path d="M5 1.5 9.5 9h-9z" /></svg>,
  fall: <svg className="du-mark" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true" focusable="false"><path d="M5 8.5 .5 1h9z" /></svg>,
  to: (
    <svg className="du-mark du-mark--to" viewBox="0 0 12 10" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M1.5 5h8.5M7 2l3 3-3 3" /></svg>
  ),
};

/** The five leagues by data-tier, the key league.css paints each league's own hue from. */
export const TIER = ["ember", "volt", "solar", "nova", "prism"] as const;
export const tierOf = (division: number) => TIER[Math.max(1, Math.min(TOP_DIVISION, division)) - 1];
export const leagueName = (division: number) => DIVISION_NAMES[Math.max(1, Math.min(TOP_DIVISION, division)) - 1];

/** A student's own Eyecon (its tile, else iris.png), drawn at whatever size its box is.
 *  Decorative wherever it appears: the name beside it says who it is. The backdrop is left off,
 *  because on the night a coloured square would read as a card, not a pilot. `size` is the
 *  largest the box ever gets; league.css clamps it to the box. */
export function Face({ config, size, className }: { config: Avatar; size: number; className?: string }) {
  return (
    <span className={cx("du-face", className)} aria-hidden="true">
      <Eyecon config={config ?? null} background="" size={size} />
    </span>
  );
}

/** A pilot standing in its targeting ring (the duel, a student's card, the result). */
export function Pilot({ config, side, open = false }: { config: Avatar; side: "you" | "them"; open?: boolean }) {
  return (
    <div className="du-pilot" data-side={side} data-open={open || undefined} aria-hidden="true">
      <Face config={config} size={232} />
      {open && <b className="du-pilot__q">?</b>}
    </div>
  );
}

/** The duel's halves, action lines and seam: drawn, never read. */
export function Halves({ seam = true, sides = ["you", "them"] }: { seam?: boolean; sides?: Array<"you" | "them"> }) {
  return (
    <>
      {sides.map((s) => <i key={s} className="du-half" data-side={s} aria-hidden="true" />)}
      <i className="du-lines" aria-hidden="true" />
      {seam && <i className="du-seam" aria-hidden="true" />}
    </>
  );
}

/* ── Phone or laptop. The CSS decides the layout with the shell's own query (game.css); the
   few things only script can decide (the lane window's 9, 7 or 5, where the key and the call
   chips go) read the same query here, so the two can never disagree. ── */
export const PHONE_QUERY =
  "(pointer: coarse) and (orientation: portrait), (max-width: 700px) and (pointer: fine), (max-width: 700px) and (min-height: 521px)";
/** A phone on its side: the shell's rail layout, but too short for the key to wait in my card. */
export const SIDEWAYS_QUERY = "(pointer: coarse) and (orientation: landscape) and (max-height: 520px)";
/* A phone is short, and the duel and lanes tighten to 5 lanes, when the height left under the
   HUD's ticker row is under what 7 lanes need above the key: 831 px at the worst, me 7th at 360
   wide. Tight is the step under that, for a short phone that also carries the ticker (360×640
   with "save your streak"). The thresholds are measured, not designed. */
const SHORT_PX = 840;
const TIGHT_PX = 650;
/** short and tight read the height the screen's lanes actually get; low is the plain window
 *  height, for the ceremony, which covers the HUD. */
export interface Fit { phone: boolean; short: boolean; tight: boolean; low: boolean; sideways: boolean }
const LAPTOP: Fit = { phone: false, short: false, tight: false, low: false, sideways: false };
let fit: Fit = LAPTOP;
/* On a phone the HUD's ticker ("save your streak", a running boost) is a second row, and it
   takes its height from the lanes'. This is the HUD's height less its height without the
   ticker: -1 until the HUD is on the page, then kept fresh by a ResizeObserver on it. */
let ticker = -1;
function tickerRow(): number {
  const hud = document.querySelector(".gm-hud");
  if (!hud) return -1;
  const row = hud.querySelector(".gm-hud__ticker");
  if (!row) return 0;
  let rest = 0;
  for (const el of hud.children) if (el !== row) rest = Math.max(rest, el.getBoundingClientRect().bottom);
  return Math.max(0, Math.round(row.getBoundingClientRect().bottom - rest));
}
function readFit(): Fit {
  if (typeof window === "undefined") return LAPTOP;
  if (ticker < 0) ticker = tickerRow();
  const phone = window.matchMedia(PHONE_QUERY).matches;
  const room = window.innerHeight - Math.max(ticker, 0);
  const short = phone && room < SHORT_PX;
  const tight = short && room < TIGHT_PX;
  const low = phone && window.innerHeight < 760;
  const sideways = !phone && window.matchMedia(SIDEWAYS_QUERY).matches;
  if (phone !== fit.phone || short !== fit.short || tight !== fit.tight || low !== fit.low || sideways !== fit.sideways) {
    fit = { phone, short, tight, low, sideways };
  }
  return fit;
}
function subscribeFit(change: () => void) {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", change);
  window.addEventListener("resize", change);
  // The ticker comes and goes while the screen is up (today's first Lumen ends the streak clock).
  const hud = document.querySelector(".gm-hud");
  const ro = hud && typeof ResizeObserver !== "undefined"
    ? new ResizeObserver(() => { ticker = tickerRow(); change(); })
    : null;
  if (hud) ro?.observe(hud);
  return () => {
    mq.removeEventListener("change", change);
    window.removeEventListener("resize", change);
    ro?.disconnect();
    // The next screen measures its own HUD.
    ticker = -1;
  };
}
export function useFit(): Fit {
  return useSyncExternalStore(subscribeFit, readFit, () => LAPTOP);
}

/** "5 days 4 hours", for the clock's spoken label ("5d 04h" is for eyes). */
export function spokenSpan(ms: number): string {
  const t = Math.max(0, ms);
  const d = Math.floor(t / 86_400_000);
  const h = Math.floor((t % 86_400_000) / 3_600_000);
  const m = Math.floor((t % 3_600_000) / 60_000);
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (d > 0) return `${unit(d, "day")} ${unit(h, "hour")}`;
  if (h > 0) return `${unit(h, "hour")} ${unit(m, "minute")}`;
  return unit(m, "minute");
}

/** "5d 04h": the round clock pads its hours, as a game's timer does. countdownLabel
 *  ("5d 4h") stays the source; this only pads the figure after the day. */
export const clockFace = (label: string) => label.replace(/^(\d+d) (\d)h$/, "$1 0$2h").replace(/^(\d+h) (\d)m$/, "$1 0$2m");
