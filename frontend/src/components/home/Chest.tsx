"use client";
/* The Daily chest: a 3D object on the floor of Iris's room, not a tile.
 *
 * Kept rules (docs/design-locks.md, Home lock), each with a test:
 *  - the drop is rendered ONLY through chestReveal(), never chest.label, in text or in any
 *    attribute: GET /api/home returns the label even while the chest is sealed, and showing
 *    it would spoil the one surprise the day has;
 *  - the ceremony opens ONLY from the claim's success callback, and only when the server
 *    granted something (`ok && !already_claimed`). A repeat reconciles to "spent", silently;
 *  - one claim in flight at a time, held by a ref: `claim.isPending` is a value from the last
 *    render, so two taps inside one frame both read "idle" and both POST. A failed claim says
 *    so and leaves the chest sealed;
 *  - an unknown chest (a failed read) is not a sealed one you can tap. */
import { useCallback, useRef, useState } from "react";
import { chestReveal, type ChestState } from "@/aurora/lib/hud";
import { useClaimChest } from "@/hooks/useHome";
import { apiErrorMessage } from "@/aurora/lib/apiError";
import { cue } from "@/lib/feedback.ts";
import { useOffline } from "@/components/lost/SignalLost.tsx";
import { ChestCeremony } from "./ChestCeremony.tsx";

const ART = "/brand/home/";

export function Chest({ chest, loading }: { chest: ChestState | null; loading?: boolean }) {
  const [justClaimed, setJustClaimed] = useState<string | null>(null);
  const [ceremony, setCeremony] = useState<string | null>(null); // the prize's key
  const [failed, setFailed] = useState(false);
  const claim = useClaimChest();
  const inFlight = useRef(false);
  const offline = useOffline(); // it dims and says why; a tap is still tried
  const tile = useRef<HTMLElement | null>(null);
  const setTile = (el: HTMLElement | null) => {
    tile.current = el;
  };

  const { sealed, label } = chestReveal(chest, justClaimed !== null);
  const unknown = !chest;

  const open = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    cue("tap");
    setFailed(false);
    claim.mutate(undefined, {
      onSettled: () => {
        inFlight.current = false;
      },
      onSuccess: (res) => {
        if (!res.ok) {
          setFailed(true);
          return;
        }
        const won = res.drop?.label ?? null;
        setJustClaimed(won ?? ""); // reconcile to spent either way
        if (!res.already_claimed && won) setCeremony(res.drop?.key ?? "");
      },
      onError: () => setFailed(true),
    });
  };

  // Focus returns to the chest, which by now has been rebuilt from a <button> into a <div>.
  const closeCeremony = useCallback(() => {
    setCeremony(null);
    tile.current?.focus();
  }, []);

  const state = loading ? "loading" : unknown ? "unknown" : sealed ? "sealed" : "spent";
  const art = <img src={`${ART}${state === "spent" ? "chest-open" : "chest-closed"}.webp`} alt="" width={132} height={132} />;

  return (
    <div className="hl-obj hl-chest" data-state={state} data-wait={(offline && state === "sealed") || undefined}>
      {state === "sealed" ? (
        <button
          ref={setTile}
          type="button"
          className="hl-obj__btn"
          data-testid="chest-tile"
          data-state={state}
          disabled={claim.isPending}
          aria-busy={claim.isPending}
          onClick={open}
        >
          <span className="hl-obj__art">{art}</span>
          {offline ? null : <span className="hl-obj__badge" aria-hidden="true">!</span>}
          <span className="hl-obj__plate">
            <b>Daily chest</b>
            <small>{claim.isPending ? "Opening" : offline ? "Needs signal" : failed ? "Tap to try again" : "Tap to open"}</small>
          </span>
        </button>
      ) : (
        <div ref={setTile} tabIndex={-1} className="hl-obj__btn" data-testid="chest-tile" data-state={state}>
          <span className="hl-obj__art">{art}</span>
          <span className="hl-obj__plate">
            <b>{state === "spent" ? "Today’s chest" : "Daily chest"}</b>
            {state === "loading" ? null : (
              <small>{state === "unknown" ? "Unavailable right now" : label}</small>
            )}
          </span>
        </div>
      )}
      {failed ? (
        <p className="hl-obj__err" role="alert">{apiErrorMessage("Couldn’t open today’s chest")}</p>
      ) : null}
      {ceremony !== null && justClaimed ? <ChestCeremony prize={ceremony} label={justClaimed} onClose={closeCeremony} /> : null}
    </div>
  );
}
