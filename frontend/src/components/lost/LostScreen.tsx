"use client";
/* The 404, "After hours": the clinic corridor after closing, and a door for every place in the
 * app. It stands outside the game shell, so it has no HUD and no tab bar: the five keys are the
 * way back. Signed out, only the way in is lit. The words and the doors are lostModel's. */
import { useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/screens/AuthContext";
import { useIdlePause } from "@/components/craft/useIdlePause.ts";
import { GameKey } from "@/components/game/GameKey.tsx";
import { Corridor } from "./Corridor.tsx";
import { lostWords, PLACES, type Room } from "./lostModel.ts";

const never = () => () => {};

/** Who is signed in, or undefined until it is known: the server's HTML cannot know, and a
 *  browser with the cookie but no saved user has to ask first. Null is signed out. */
export function useWho() {
  const { user, loading } = useAuth();
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  return !inBrowser || (loading && !user) ? undefined : user;
}

export function LostScreen() {
  const who = useWho();
  const words = lostWords(who === undefined ? null : !!who);
  const [open, setOpen] = useState<Room | null>(null);
  const root = useRef<HTMLElement>(null);
  useIdlePause(root);
  const way = (room: Room) => ({
    className: "lc-way", "data-place": room,
    onPointerEnter: () => setOpen(room), onPointerLeave: () => setOpen(null),
    onFocus: () => setOpen(room), onBlur: () => setOpen(null),
  });
  return (
    <main id="main" ref={root} className="lc gm-layer" data-testid="lost" data-doors={words.doors.length || undefined}>
      <Corridor lit={words.lit} open={open} onPoint={setOpen} />
      <div className="lc-front">
        <div className="lc-sign">
          <i className="lc-rod" aria-hidden="true" /><i className="lc-rod" aria-hidden="true" />
          <p className="lc-ribbon">404</p>
          <h1 className="lc-title">Room not found</h1>
          <p className="lc-line">{words.line}</p>
        </div>
        <nav className="lc-foot lc-keys" aria-label="Ways out">
          <span {...way("home")} data-gold="">
            <GameKey tone="gold" size="lg" block pulse href={words.key.href} data-testid="lost-home">{words.key.label}</GameKey>
          </span>
          {words.doors.map((r) => (
            <span key={r} {...way(r)}>
              <GameKey block href={PLACES[r].href} data-testid={`lost-${r}`}>
                <img src={PLACES[r].art} alt="" width={26} height={26} />{PLACES[r].label}
              </GameKey>
            </span>
          ))}
        </nav>
      </div>
    </main>
  );
}
