"use client";
/* The corridor: one-point perspective in CSS. Five planes, each drawn face on, and three
 * stand-ups (the wet-floor sign, the lamp, Iris). Every plane carries its own camera and the
 * room paints in document order; a shared preserve-3d scene let Chrome's depth sort drop planes
 * that touch and put the room's own box in front of the doors (lost.css has the sums).
 *
 * All of it is scenery to a screen reader. The words and the keys are the page. */
import Link from "next/link";
import { useState } from "react";
import { Door } from "./Door.tsx";
import { LostIris } from "./LostIris.tsx";
import { PLACES, type Room } from "./lostModel.ts";

const three = [0, 1, 2];

/** The lamp over Iris, with the dust its light picks out. */
export function Lamp() {
  return <span className="lc-lamp"><i className="lc-lamp__cord" /><i className="lc-lamp__shade" /><i className="lc-lamp__bulb" /></span>;
}
export function Dust() {
  return <span className="lc-motes">{[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} className="lc-mote" />)}</span>;
}

/** The two rods a sign hangs from inside the game shell. A screen there clips what it holds, so
 *  they hang from the window's own top, behind the HUD, down to behind the sign. */
export function Rods() {
  return <span className="lc-rods" aria-hidden="true"><i /><i /></span>;
}

export function Corridor({ lit = [], out = false, open = null, onPoint }: {
  lit?: Room[];
  /** The power cut: no lamp, no doors lit, one red emergency light. */
  out?: boolean;
  open?: Room | null;
  /** Given, the lit doors are links, and this hears which one is being pointed at. */
  onPoint?: (room: Room | null) => void;
}) {
  const [here, setHere] = useState(false);
  const on = (r: Room) => !out && lit.includes(r);
  const door = (r: Room, flat = true) => (
    <Door key={r} place={r} lit={on(r)} open={open === r}
      href={flat && onPoint && on(r) ? PLACES[r].href : undefined} onPoint={(is) => onPoint?.(is ? r : null)} />
  );
  return (
    <div className="lc-hall" data-power={out ? "out" : undefined} data-here={here || undefined} aria-hidden="true">
      <div className="lc-room">
        <div className="lc-plane lc-ceil">{three.map((i) => <i key={i} className="lc-panel" />)}</div>
        <div className="lc-plane lc-floor">
          {(["tutor", "home", "league", "cards", "patients"] as Room[]).filter(on).map((r) => <i key={r} className="lc-spill" data-place={r} />)}
          <i className={out ? "lc-redpool" : "lc-pool"} />
          {out ? null : <i className="lc-link" />}
          <i className="lc-shadow" />
          {out ? null : <i className="lc-shadow lc-shadow--wet" />}
        </div>
        <div className="lc-plane lc-end">
          <span className="lc-clock"><b>{out ? "--:--" : "04:04"}</b></span>
          {out ? <><i className="lc-glow" /><span className="lc-beacon"><i /></span></> : null}
          <span className="lc-end__doors">{(["tutor", "home", "league"] as Room[]).map((r) => door(r))}</span>
        </div>
        <div className="lc-plane lc-wall lc-wall--l">
          <span className="lc-frame lc-frame--chart"><b>E</b><b>F P</b><b>T O Z</b><b>L P E D</b></span>
          {door("cards", false)}
        </div>
        <div className="lc-plane lc-wall lc-wall--r">
          <span className="lc-frame lc-frame--notice">{three.map((i) => <i key={i} />)}</span>
          {door("patients", false)}
        </div>
        {/* A side door is too thin and too steep to press: its link is a flat strip over it. */}
        {onPoint ? (["cards", "patients"] as Room[]).filter(on).map((r) => (
          <Link key={r} className="lc-tap" data-place={r} href={PLACES[r].href} tabIndex={-1}
            onPointerEnter={() => onPoint(r)} onPointerLeave={() => onPoint(null)} />
        )) : null}
        {out ? null : (
          <>
            <div className="lc-stand lc-stand--wet">
              <span className="lc-wet">
                <svg viewBox="0 0 52 68" focusable="false">
                  <path className="w1" d="M16 8h26l8 56h-9l-2-9H23l-2 9h-5z" />
                  <path className="w2" d="M10 5h26l8 60h-8l-2-9H12l-2 9H2z" />
                  <path className="w3" d="M23 14l13 26H10z" />
                  <path d="M23 23v8M23 35.5v.2M18 9h10" />
                </svg>
              </span>
            </div>
            <div className="lc-stand lc-stand--lamp"><Lamp /><i className="lc-cone" /><Dust /></div>
          </>
        )}
        <div className="lc-stand lc-stand--iris">
          <LostIris onHere={() => setHere(true)} />
          <span className="lc-huh">?</span>
        </div>
      </div>
    </div>
  );
}
