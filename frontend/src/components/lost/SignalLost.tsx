"use client";
/* Offline. In the game shell the signal is a pill in the HUD, where the streak's clock stands,
 * so it can stay up for minutes and never covers a control. Everywhere else it is a strip that
 * takes its own row above the page, for the same reason. It says what stops working and
 * promises nothing about later. */
import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { gameScreen } from "@/components/game/screens.ts";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** False on the server and in the first client render, so hydration always agrees. */
export function useOffline(): boolean {
  return useSyncExternalStore(subscribe, () => !navigator.onLine, () => false);
}

export function SignalPill() {
  return (
    <span className="gm-pill lc-signal" role="alert" data-testid="signal-lost">
      <svg className="lc-signal__bars" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M4 20v-4M10 20v-8M16 20V8" /><path className="x" d="M3 4l18 17" />
      </svg>
      Signal lost
      <small className="gm-pill__long">can’t save until you’re back</small>
      <small className="gm-pill__short">can’t save</small>
    </span>
  );
}

/** For every page without a HUD: sign-in, check-in, the Studio, the staff room, the 404. */
export function SignalLost() {
  const offline = useOffline();
  const pathname = usePathname();
  if (!offline || gameScreen(pathname ?? "")) return null;
  // The sign-in has loaded none of the redesign's faces, and offline it cannot fetch one.
  return <div className={`lc-signal-top gm-layer${pathname === "/" ? " lc-signal-top--signin" : ""}`}><SignalPill /></div>;
}
